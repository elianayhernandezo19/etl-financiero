/**
 * bvc-indices.scraper.js
 * ──────────────────────────────────────────────────────────────────────────────
 * Extrae los índices accionarios de la BVC para una fecha dada.
 *
 * PÁGINA OBJETIVO
 *   https://www.bvc.com.co/mercado-local-en-linea?tab=indices_accionarios
 *
 * ESTRUCTURA DE LA PÁGINA (Angular SPA)
 * ──────────────────────────────────────
 * BVC es una Single Page Application hecha en Angular. Los datos NO están
 * en el HTML inicial — llegan mediante peticiones HTTP internas que Angular
 * dispara después de cargar. Por eso necesitamos Playwright y tiempos de espera.
 *
 * La página tiene:
 *  ┌─ Dropdown de fecha ──────────────────────────────────────────────────┐
 *  │  Muestra la fecha seleccionada en formato YYYY/MM/DD.                │
 *  │  Puede ser un <select> nativo o un componente Angular personalizado. │
 *  └──────────────────────────────────────────────────────────────────────┘
 *  ┌─ Tabla de índices ───────────────────────────────────────────────────┐
 *  │  Columnas: Índices | Valor hoy | Valor ayer | Var. abs | Var. %      │
 *  │  Filas: MSCI COLCAP, COLSC, COLIR, COLEQTY, MSCI NUAM USD, ...      │
 *  └──────────────────────────────────────────────────────────────────────┘
 *
 * CÓMO AJUSTAR SELECTORES SI LA PÁGINA CAMBIA
 * ─────────────────────────────────────────────
 * 1. Corre el script con HEADLESS=false para ver el navegador
 * 2. Abre DevTools (F12) → Elements
 * 3. Busca el dropdown de fecha → copia su selector CSS
 * 4. Actualiza SELECTORES_FECHA o SELECTORES_TABLA abajo
 * 5. Los screenshots debug-bvc-*.png también te ayudan a ver qué cargó
 */

import { BaseScraper } from '../core/index.js'

// ── Constantes ────────────────────────────────────────────────────────────────

const BVC_URL = 'https://www.bvc.com.co/mercado-local-en-linea?tab=indices_accionarios'

/**
 * Selectores candidatos para el dropdown de fecha.
 * Se prueban en orden hasta encontrar el que existe en el DOM.
 * Agrega o modifica si BVC cambia su estructura HTML.
 */
const SELECTORES_FECHA = [
  'select',                                          // <select> nativo simple
  'app-date-filter select',                          // componente Angular con select interno
  '[class*="date-filter"] select',                   // clase que contiene "date-filter"
  '[class*="filter"] select',                        // select dentro de cualquier filtro
  'app-filter select',                               // componente app-filter
  '.dropdown-period select',                         // dropdown period
]

/**
 * Selectores candidatos para la tabla de datos.
 * Se prueban en orden hasta encontrar la primera que exista.
 */
const SELECTORES_TABLA = [
  'table',                                           // tabla HTML estándar
  'app-table table',                                 // dentro de componente Angular
  '[class*="table-content"] table',
  '[class*="market-table"] table',
  'mat-table',                                       // Angular Material table
]

/** Tiempo de espera inicial para que Angular renderice el contenido (ms) */
const ESPERA_RENDER_MS = 5000

/** Tiempo de espera después de cambiar la fecha para que la tabla se actualice (ms) */
const ESPERA_ACTUALIZACION_MS = 3000

// ── Scraper ───────────────────────────────────────────────────────────────────

export class BvcIndicesScraper extends BaseScraper {
  /**
   * @param {Object}  [options]
   * @param {boolean} [options.headless=true]  - false para ver el navegador en pantalla
   * @param {boolean} [options.debug=false]    - activa logs detallados en consola
   */
  constructor(options = {}) {
    super({
      headless:       true,
      blockResources: false,  // BVC Angular necesita cargar su JS/CSS completamente
      defaultTimeout: 30000,  // la SPA puede tardar en responder
      retryAttempts:  3,
      ...options,
    })
  }

  // ── API pública ─────────────────────────────────────────────────────────────

  /**
   * Extrae los índices accionarios para la fecha indicada.
   *
   * Complejidad: O(n) donde n = número de filas en la tabla.
   *
   * @param {string} fecha - Formato 'YYYY/MM/DD', ej. '2026/03/20'
   * @returns {Promise<Array<{
   *   fecha: string,
   *   indice: string,
   *   valorHoy: number,
   *   valorAyer: number,
   *   variacionAbsoluta: number,
   *   variacionPorcentual: number
   * }>>}
   */
  async extraerPorFecha(fecha) {
    await this.start()
    try {
      return await this._extraer(fecha)
    } finally {
      await this.close()
    }
  }

  // ── Lógica interna ──────────────────────────────────────────────────────────

  async _extraer(fecha) {
    // ── PASO 1: Navegar a la página ──────────────────────────────────────────
    this.logger.info(`Navegando a BVC Índices Accionarios → ${BVC_URL}`)

    // networkidle espera a que no haya peticiones HTTP activas (ideal para SPAs)
    await this.goto(BVC_URL, { waitUntil: 'networkidle' })

    // ── PASO 2: Esperar que Angular renderice el contenido ───────────────────
    // Angular descarga módulos y hace peticiones a su API interna antes de
    // mostrar la tabla. Sin este wait, el DOM estará vacío.
    this.logger.info(`Esperando renderizado Angular (${ESPERA_RENDER_MS}ms)...`)
    await this.wait(ESPERA_RENDER_MS)

    // Screenshot 1: ver qué cargó la página inicial
    await this.screenshot('debug-bvc-1-inicial.png')
    this.logger.info('Screenshot guardado: debug-bvc-1-inicial.png')

    // ── PASO 3: Seleccionar la fecha en el dropdown ─────────────────────────
    await this._seleccionarFecha(fecha)

    // ── PASO 4: Esperar actualización de la tabla ────────────────────────────
    this.logger.info(`Esperando actualización de datos (${ESPERA_ACTUALIZACION_MS}ms)...`)
    await this.wait(ESPERA_ACTUALIZACION_MS)

    // Screenshot 2: ver la tabla con la fecha seleccionada
    await this.screenshot('debug-bvc-2-tabla.png')
    this.logger.info('Screenshot guardado: debug-bvc-2-tabla.png')

    // ── PASO 5: Extraer los datos de la tabla ────────────────────────────────
    const datos = await this._extraerTabla(fecha)
    this.logger.info(`Extracción completada: ${datos.length} índices para ${fecha}`)

    return datos
  }

  /**
   * Selecciona la fecha en el componente react-date-picker de la página.
   *
   * BVC usa react-date-picker con inputs individuales:
   *   input[name="year"]  — 4 dígitos
   *   input[name="month"] — 1-2 dígitos
   *   input[name="day"]   — 1-2 dígitos
   *
   * Estrategia:
   *  1. Busca los inputs de react-date-picker y llena año, mes, día
   *  2. Fallback: intenta con <select> nativo si no hay date-picker
   *
   * @param {string} fecha - 'YYYY/MM/DD'
   */
  async _seleccionarFecha(fecha) {
    this.logger.info(`Configurando fecha: ${fecha}`)

    // Parsear la fecha en sus componentes
    const [anio, mes, dia] = fecha.split('/')

    // ─ Intento 1: react-date-picker con inputs individuales ──────────────────
    const tieneYearInput = await this.exists('input[name="year"]')
    const tieneMonthInput = await this.exists('input[name="month"]')
    const tieneDayInput = await this.exists('input[name="day"]')

    if (tieneYearInput && tieneMonthInput && tieneDayInput) {
      this.logger.info('react-date-picker detectado. Llenando año, mes y día...')

      // Usar page.fill() que dispara eventos input/change correctamente para React
      await this.page.fill('input[name="year"]', anio)
      this.logger.debug(`Input year → "${anio}"`)
      await this.page.fill('input[name="month"]', String(parseInt(mes)))
      this.logger.debug(`Input month → "${String(parseInt(mes))}"`)
      await this.page.fill('input[name="day"]', String(parseInt(dia)))
      this.logger.debug(`Input day → "${String(parseInt(dia))}"`)

      // Clic fuera del date-picker para cerrar y confirmar la fecha
      await this.page.click('body', { position: { x: 10, y: 10 } })
      await this.wait(2000)

      this.logger.info(`Fecha ${fecha} ingresada en react-date-picker`)
      return
    }

    // ─ Intento 2: <select> nativo ────────────────────────────────────────────
    for (const selector of SELECTORES_FECHA) {
      if (await this.exists(selector)) {
        this.logger.info(`Dropdown <select> encontrado: "${selector}"`)
        const opciones = await this.getSelectOptions(selector)
        this.logger.info(`Opciones: ${JSON.stringify(opciones)}`)

        const fechaNorm = fecha.replace(/[\s/]/g, '')
        const opcion = opciones.find((o) =>
          o.nombre.replace(/[\s/]/g, '') === fechaNorm ||
          o.value.replace(/[\s/]/g, '') === fechaNorm
        )

        if (opcion) {
          await this.selectOption(selector, opcion.value)
          this.logger.info(`Fecha seleccionada: "${opcion.nombre}"`)
          return
        }
      }
    }

    this.logger.warn(
      `No se pudo seleccionar la fecha "${fecha}" automáticamente.\n` +
      '  → La tabla mostrará la última fecha cargada por defecto.\n' +
      '  → Corre con HEADLESS=false para inspeccionar el dropdown.'
    )
  }

  /**
   * Limpia un input numérico y escribe el valor nuevo.
   * Usa triple clic para seleccionar todo y luego teclea el valor.
   *
   * @param {string} selector - Selector CSS del input
   * @param {string} valor    - Valor a escribir
   */
  async _llenarInputFecha(selector, valor) {
    // Triple clic selecciona todo el contenido del input
    await this.page.click(selector, { clickCount: 3 })
    await this.page.type(selector, valor)
    this.logger.debug(`Input ${selector} → "${valor}"`)
  }

  /**
   * Extrae todas las filas de la tabla de índices desde el DOM.
   *
   * Complejidad temporal: O(n) — itera una vez sobre las n filas de la tabla.
   *
   * Limpieza de datos aplicada:
   *  - Elimina comas (separadores de miles): "1,675.30" → 1675.30
   *  - Elimina %, flechas y espacios: "-1.92%▼" → -1.92
   *  - Filtra filas vacías o sin nombre de índice
   *  - Filtra filas donde valorHoy es NaN (encabezados, separadores)
   *
   * @param {string} fecha
   * @returns {Promise<Array>}
   */
  async _extraerTabla(fecha) {
    // Encontrar qué selector de tabla existe en el DOM
    let selectorTabla = null
    for (const sel of SELECTORES_TABLA) {
      if (await this.exists(sel)) {
        selectorTabla = sel
        this.logger.info(`Tabla encontrada con selector: "${selectorTabla}"`)
        break
      }
    }

    if (!selectorTabla) {
      this.logger.warn(
        'No se encontró tabla en la página.\n' +
        '  → Revisa debug-bvc-2-tabla.png para ver el estado visual.\n' +
        '  → Usa HEADLESS=false y F12 para inspeccionar el DOM.'
      )
      await this._logHtmlDiagnostico()
      return []
    }

    // ── Diagnóstico: ver qué hay realmente en la tabla ───────────────────────
    // Muestra las primeras filas con su texto para ayudar a ajustar selectores
    // si la estructura difiere de lo esperado.
    const diagnostico = await this.evaluate((sel) => {
      const tablas = Array.from(document.querySelectorAll(sel))
      return tablas.map((tbl, i) => {
        const filas = Array.from(tbl.querySelectorAll('tr'))
        return {
          tablaIndex:    i,
          totalFilas:    filas.length,
          tieneTbody:    tbl.querySelector('tbody') !== null,
          textoCeldas:   filas.slice(0, 5).map((tr) =>
            Array.from(tr.querySelectorAll('td, th')).map((c) => c.textContent.trim())
          ),
        }
      })
    }, selectorTabla)

    this.logger.debug(
      `Diagnóstico de tablas (selector="${selectorTabla}"):\n` +
      JSON.stringify(diagnostico, null, 2)
    )

    // Ejecutar la extracción dentro del contexto del navegador (evaluate).
    // Todo lo que está dentro del callback se ejecuta en la página, NO en Node.js.
    const filas = await this.evaluate(
      ({ sel, fechaParam }) => {
        /**
         * Convierte el texto de una celda a número flotante.
         * Elimina todo excepto dígitos, punto decimal y signo menos.
         * Ejemplos:
         *   "1,675.30"  → 1675.30
         *   "-1.92%▼"   → -1.92
         *   "+21.66▲"   → 21.66
         */
        const toFloat = (txt) => {
          if (!txt) return NaN
          const limpio = txt.trim().replace(/[^0-9.\-]/g, '')
          return parseFloat(limpio)
        }

        /**
         * Obtiene el valor de una celda td.
         * Prioriza el atributo title del div interno (valor limpio sin HTML),
         * descartando "[object Object]" que BVC genera en la columna de variación %.
         * Fallback: textContent del td.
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

        // Elegir la tabla con más filas entre todas las que coincidan con el selector
        const tablas = Array.from(document.querySelectorAll(sel))
        const tablaConDatos = tablas.reduce(
          (mejor, t) =>
            t.querySelectorAll('tr').length > mejor.querySelectorAll('tr').length ? t : mejor,
          tablas[0] ?? document.createElement('table')
        )

        // Intentar con tbody tr primero, luego tr que tengan td directamente
        let filas = Array.from(tablaConDatos.querySelectorAll('tbody tr'))
        if (filas.length === 0) {
          filas = Array.from(tablaConDatos.querySelectorAll('tr'))
            .filter((tr) => tr.querySelectorAll('td').length >= 2)
        }

        return filas.map((tr) => {
          const tds = Array.from(tr.querySelectorAll('td'))
          return {
            fecha:               fechaParam,
            indice:              getCellValue(tds[0]),
            valorHoy:            toFloat(getCellValue(tds[1])),
            valorAyer:           toFloat(getCellValue(tds[2])),
            variacionAbsoluta:   toFloat(getCellValue(tds[3])),
            variacionPorcentual: toFloat(getCellValue(tds[4])),
          }
        })
      },
      { sel: selectorTabla, fechaParam: fecha }
    )

    // Algoritmo de limpieza: O(n) — filtrar filas inválidas
    return filas.filter((r) => r.indice.length > 0 && !isNaN(r.valorHoy))
  }

  /**
   * Captura un fragmento del HTML actual para ayudar a depurar
   * cuando no se encuentra la tabla esperada.
   */
  async _logHtmlDiagnostico() {
    try {
      const html = await this.page.content()
      // Mostrar solo los primeros 3000 caracteres para no saturar la consola
      this.logger.debug(`HTML de la página (extracto):\n${html.slice(0, 3000)}\n[...truncado]`)
    } catch {
      this.logger.warn('No se pudo capturar HTML de diagnóstico')
    }
  }
}
