/**
 * bvc-acciones.scraper.js
 * ──────────────────────────────────────────────────────────────────────────────
 * Extrae datos OHLCV de acciones colombianas desde BVC Renta Variable.
 * En el mismo ciclo extrae dos sub-tabs:
 *
 * 1. MERCADO LOCAL (Contado) — 11 columnas
 *    URL: ?tab=renta-variable_mercado-local
 *    Cols: 0-Nemotécnico, 1-Close, 2-Var%, 3-Volúmenes, 4-Cantidad,
 *          5-VarAbs, 6-Open, 7-High, 8-Low, 9-Promedio, 10-Emisor
 *
 * 2. MERCADO GLOBAL COLOMBIANO (MGC) — 7 columnas
 *    URL: ?tab=renta-variable_mercado-global-colombiano
 *    Cols: 0-Nemotécnico, 1-Close, 2-Var%, 3-Volúmenes, 4-Cantidad,
 *          5-VarAbs, 6-Emisor
 *    ⚠ MGC NO tiene open/high/low → se asigna open=high=low=close
 *
 * La tabla solo muestra UN DÍA a la vez. Para histórico se debe iterar fechas.
 */

import { BaseScraper } from '../core/index.js'

// ── Constantes ────────────────────────────────────────────────────────────────

const BVC_LOCAL_URL  = 'https://www.bvc.com.co/mercado-local-en-linea?tab=renta-variable_mercado-local'
const BVC_GLOBAL_URL = 'https://www.bvc.com.co/mercado-local-en-linea?tab=renta-variable_mercado-global-colombiano'

/**
 * Selectores candidatos para la tabla de datos.
 * Se prueban en orden hasta encontrar la primera que exista.
 */
const SELECTORES_TABLA = [
  'table',
  'app-table table',
  '[class*="table-content"] table',
  '[class*="market-table"] table',
  'mat-table',
]

/** Tiempo de espera para que la SPA renderice el contenido (ms) */
const ESPERA_RENDER_MS = 6000

/** Tiempo de espera después de cambiar la fecha (ms) */
const ESPERA_ACTUALIZACION_MS = 4000

/**
 * Acciones colombianas del portafolio.
 * Se usan para filtrar solo las filas que nos interesan de la tabla.
 */
const PORTAFOLIO_BVC = [
  'ECOPETROL', 'ISA', 'GEB', 'PFCIBEST', 'CIBEST',
  'PROMIGAS', 'CELSIA', 'CORFICOLCF', 'PFGRUPSURA',
  'GRUPOSURA', 'NUTRESA', 'BOGOTA',
]

// ── Scraper ───────────────────────────────────────────────────────────────────

export class BvcAccionesScraper extends BaseScraper {
  /**
   * @param {Object}  [options]
   * @param {boolean} [options.headless=true]
   * @param {boolean} [options.debug=false]
   */
  constructor(options = {}) {
    super({
      headless:       true,
      blockResources: false,   // BVC necesita su JS/CSS completo
      defaultTimeout: 30000,
      retryAttempts:  3,
      ...options,
    })
  }

  // ── API pública ─────────────────────────────────────────────────────────────

  /**
   * Extrae acciones de Mercado Local y Mercado Global Colombiano
   * para la fecha indicada, en un solo ciclo de navegador.
   *
   * Complejidad: O(n + m) donde n = filas local, m = filas global.
   *
   * @param {string} fecha - Formato 'YYYY/MM/DD', ej. '2026/03/19'
   * @returns {Promise<{ local: { raw, formatted }, global: { raw, formatted } }>}
   */
  async extraerPorFecha(fecha) {
    await this.start()
    try {
      const local  = await this._extraerLocal(fecha)
      const global = await this._extraerGlobal(fecha)
      return { local, global }
    } finally {
      await this.close()
    }
  }

  // ── Lógica interna ──────────────────────────────────────────────────────────

  async _extraerLocal(fecha) {
    // PASO 1: Navegar
    this.logger.info(`Navegando a BVC Mercado Local → ${BVC_LOCAL_URL}`)
    await this.goto(BVC_LOCAL_URL, { waitUntil: 'networkidle' })

    // PASO 2: Esperar renderizado
    this.logger.info(`Esperando renderizado SPA (${ESPERA_RENDER_MS}ms)...`)
    await this.wait(ESPERA_RENDER_MS)
    await this.screenshot('debug-bvc-rv-1-inicial.png')

    // PASO 3: Seleccionar fecha
    await this._seleccionarFecha(fecha)

    // PASO 4: Esperar actualización
    this.logger.info(`Esperando actualización de datos (${ESPERA_ACTUALIZACION_MS}ms)...`)
    await this.wait(ESPERA_ACTUALIZACION_MS)
    await this.screenshot('debug-bvc-rv-2-tabla.png')

    // PASO 5: Extraer datos crudos de la tabla
    const raw = await this._extraerTabla()
    this.logger.info(`Mercado Local: ${raw.length} acciones encontradas`)

    // PASO 6: Transformar al formato stock_data — O(n)
    const fechaISO = fecha.replace(/\//g, '-')
    const formatted = raw
      .filter((r) => r.symbol && r.symbol.length > 0)
      .map((r) => ({
        symbol: r.symbol,
        date:   fechaISO,
        open:   r.open,
        high:   r.high,
        low:    r.low,
        close:  r.close,
        volume: r.volume,
      }))
      .filter((r) => !isNaN(r.close) && r.close > 0)

    return { raw, formatted }
  }

  // ── Mercado Global Colombiano ───────────────────────────────────────────────

  /**
   * Navega al tab MGC y extrae la tabla global.
   * Reutiliza el navegador ya abierto.
   *
   * Columnas MGC (7 columnas):
   *   0: Nemotécnico  1: Último precio  2: Var %  3: Volúmenes
   *   4: Cantidad  5: Var absoluta  6: Emisor
   * ⚠ No tiene open/high/low → se usa close para los tres.
   */
  async _extraerGlobal(fecha) {
    this.logger.info(`Navegando a BVC Mercado Global → ${BVC_GLOBAL_URL}`)
    await this.goto(BVC_GLOBAL_URL, { waitUntil: 'networkidle' })

    this.logger.info(`Esperando renderizado SPA (${ESPERA_RENDER_MS}ms)...`)
    await this.wait(ESPERA_RENDER_MS)

    await this._seleccionarFecha(fecha)

    this.logger.info(`Esperando actualización de datos (${ESPERA_ACTUALIZACION_MS}ms)...`)
    await this.wait(ESPERA_ACTUALIZACION_MS)
    await this.screenshot('debug-bvc-mgc-tabla.png')

    const raw = await this._extraerTablaGlobal()
    this.logger.info(`Mercado Global: ${raw.length} activos encontrados`)

    const fechaISO = fecha.replace(/\//g, '-')
    const formatted = raw
      .filter((r) => r.symbol && r.symbol.length > 0)
      .map((r) => ({
        symbol: r.symbol,
        date:   fechaISO,
        open:   r.close,   // MGC no tiene open → usar close
        high:   r.close,   // MGC no tiene high → usar close
        low:    r.close,   // MGC no tiene low  → usar close
        close:  r.close,
        volume: r.volume,
      }))
      .filter((r) => !isNaN(r.close) && r.close > 0)

    return { raw, formatted }
  }

  /**
   * Extrae la tabla del Mercado Global Colombiano (7 columnas).
   * Complejidad: O(m) — una pasada sobre las m filas.
   *
   * @returns {Promise<Array>}
   */
  async _extraerTablaGlobal() {
    let selectorTabla = null
    for (const sel of SELECTORES_TABLA) {
      if (await this.exists(sel)) {
        selectorTabla = sel
        this.logger.info(`Tabla global encontrada: "${selectorTabla}"`)
        break
      }
    }

    if (!selectorTabla) {
      this.logger.warn('No se encontró tabla MGC en la página.')
      return []
    }

    const filas = await this.evaluate((sel) => {
      const getCellValue = (td) => {
        if (!td) return ''
        const div = td.querySelector('div[title]')
        if (div) {
          const title = div.getAttribute('title')
          if (title && title !== '[object Object]') return title.trim()
        }
        return (td.innerText ?? td.textContent ?? '').trim()
      }

      const toFloat = (txt) => {
        if (!txt || txt === '-') return NaN
        return parseFloat(txt.replace(/[^0-9.\-]/g, ''))
      }

      const tablas = Array.from(document.querySelectorAll(sel))
      const tabla = tablas.reduce(
        (mejor, t) =>
          t.querySelectorAll('tr').length > mejor.querySelectorAll('tr').length ? t : mejor,
        tablas[0] ?? document.createElement('table')
      )

      let rows = Array.from(tabla.querySelectorAll('tbody tr'))
      if (rows.length === 0) {
        rows = Array.from(tabla.querySelectorAll('tr'))
          .filter((tr) => tr.querySelectorAll('td').length >= 5)
      }

      // Mapeo MGC: Col 0=symbol, 1=close, 3=volume, 6=emisor
      return rows.map((tr) => {
        const tds = Array.from(tr.querySelectorAll('td'))
        return {
          symbol: getCellValue(tds[0]),
          close:  toFloat(getCellValue(tds[1])),
          volume: Math.round(toFloat(getCellValue(tds[3]))),
          emisor: getCellValue(tds[6]),
        }
      })
    }, selectorTabla)

    this.logger.info(`Filas MGC extraídas del DOM: ${filas.length}`)
    return filas.filter((r) => r.symbol.length > 0 && !isNaN(r.close))
  }

  /**
   * Selecciona la fecha en el react-date-picker de la página.
   * @param {string} fecha - 'YYYY/MM/DD'
   */
  async _seleccionarFecha(fecha) {
    this.logger.info(`Configurando fecha: ${fecha}`)
    const [anio, mes, dia] = fecha.split('/')

    // react-date-picker con inputs individuales
    const tieneInputs = await this.exists('input[name="year"]') &&
                         await this.exists('input[name="month"]') &&
                         await this.exists('input[name="day"]')

    if (tieneInputs) {
      this.logger.info('react-date-picker detectado. Llenando año, mes y día...')
      await this.page.fill('input[name="year"]', anio)
      await this.page.fill('input[name="month"]', String(parseInt(mes)))
      await this.page.fill('input[name="day"]', String(parseInt(dia)))

      // Clic fuera para confirmar la fecha
      await this.page.click('body', { position: { x: 10, y: 10 } })
      await this.wait(2000)
      this.logger.info(`Fecha ${fecha} ingresada correctamente`)
      return
    }

    this.logger.warn('No se encontró react-date-picker. Se usará la fecha por defecto.')
  }

  /**
   * Extrae todas las filas de la tabla de renta variable.
   *
   * Complejidad: O(n) — una pasada sobre las n filas de la tabla.
   *
   * Columnas fijas de BVC Renta Variable (Mercado local, Contado):
   *   0: Nemotécnico  1: Último precio  2: Var %  3: Volúmenes
   *   4: Cantidad  5: Var absoluta  6: Apertura  7: Máximo
   *   8: Mínimo  9: Promedio  10: Emisor
   *
   * Usa el atributo title de los <div> internos para obtener valores limpios.
   *
   * @returns {Promise<Array>}
   */
  async _extraerTabla() {
    // Encontrar la tabla
    let selectorTabla = null
    for (const sel of SELECTORES_TABLA) {
      if (await this.exists(sel)) {
        selectorTabla = sel
        this.logger.info(`Tabla encontrada: "${selectorTabla}"`)
        break
      }
    }

    if (!selectorTabla) {
      this.logger.warn('No se encontró tabla en la página.')
      return []
    }

    // Extraer datos con mapeo fijo de columnas
    const filas = await this.evaluate((sel) => {
      /**
       * Obtiene el valor limpio de una celda td.
       * Prioriza el atributo title del div interno (sin HTML ni flechas).
       * Descarta "[object Object]" que BVC genera para variación %.
       */
      const getCellValue = (td) => {
        if (!td) return ''
        const div = td.querySelector('div[title]')
        if (div) {
          const title = div.getAttribute('title')
          if (title && title !== '[object Object]') return title.trim()
        }
        return (td.innerText ?? td.textContent ?? '').trim()
      }

      const toFloat = (txt) => {
        if (!txt || txt === '-') return NaN
        return parseFloat(txt.replace(/[^0-9.\-]/g, ''))
      }

      const toInt = (txt) => {
        if (!txt || txt === '-') return NaN
        return parseInt(txt.replace(/[^0-9\-]/g, ''), 10)
      }

      // Tomar la tabla con más filas
      const tablas = Array.from(document.querySelectorAll(sel))
      const tabla = tablas.reduce(
        (mejor, t) =>
          t.querySelectorAll('tr').length > mejor.querySelectorAll('tr').length ? t : mejor,
        tablas[0] ?? document.createElement('table')
      )

      // Filas de datos (tbody tr)
      let rows = Array.from(tabla.querySelectorAll('tbody tr'))
      if (rows.length === 0) {
        rows = Array.from(tabla.querySelectorAll('tr'))
          .filter((tr) => tr.querySelectorAll('td').length >= 7)
      }

      // Mapeo fijo de columnas BVC Renta Variable
      // Col 0: Nemotécnico, 1: Último precio (close), 3: Volúmenes,
      // 6: Precio apertura, 7: Precio máximo, 8: Precio mínimo
      return rows.map((tr) => {
        const tds = Array.from(tr.querySelectorAll('td'))
        return {
          symbol: getCellValue(tds[0]),
          close:  toFloat(getCellValue(tds[1])),
          volume: Math.round(toFloat(getCellValue(tds[3]))),
          open:   toFloat(getCellValue(tds[6])),
          high:   toFloat(getCellValue(tds[7])),
          low:    toFloat(getCellValue(tds[8])),
        }
      })
    }, selectorTabla)

    this.logger.info(`Filas extraídas del DOM: ${filas.length}`)

    // Filtrar filas sin symbol o con close NaN (encabezados, "-") — O(n)
    return filas.filter((r) => r.symbol.length > 0 && !isNaN(r.close))
  }

  /**
   * Filtra solo las acciones del portafolio definido.
   * Complejidad: O(n) con Set para lookup O(1).
   *
   * @param {Array} datos - Datos formateados
   * @returns {Array} Solo las acciones del portafolio
   */
  static filtrarPortafolio(datos) {
    const set = new Set(PORTAFOLIO_BVC)
    return datos.filter((r) => set.has(r.symbol))
  }
}

export { PORTAFOLIO_BVC }
