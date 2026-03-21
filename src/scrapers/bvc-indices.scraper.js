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
   * Selecciona la fecha en el dropdown de la página.
   *
   * Estrategia en 2 pasos:
   *  1. Busca un <select> nativo → más simple y confiable
   *  2. Si no existe, intenta con el dropdown personalizado Angular
   *
   * @param {string} fecha - 'YYYY/MM/DD'
   */
  async _seleccionarFecha(fecha) {
    this.logger.info(`Buscando selector de fecha para: ${fecha}`)

    // ─ Intento 1: <select> nativo ────────────────────────────────────────────
    for (const selector of SELECTORES_FECHA) {
      if (await this.exists(selector)) {
        this.logger.info(`Dropdown encontrado con selector: "${selector}"`)

        // Listar las opciones disponibles para saber los valores exactos
        const opciones = await this.getSelectOptions(selector)
        this.logger.info(`Opciones en el dropdown: ${JSON.stringify(opciones)}`)

        // Buscar la opción cuyo texto o valor coincida con la fecha pedida.
        // BVC puede mostrar "2026/03/20" con espacios internos ("2026 /03 /20")
        // así que normalizamos quitando espacios antes de comparar.
        const fechaNorm = fecha.replace(/[\s/]/g, '')
        const opcion = opciones.find((o) =>
          o.nombre.replace(/[\s/]/g, '') === fechaNorm ||
          o.value.replace(/[\s/]/g, '') === fechaNorm
        )

        if (opcion) {
          this.logger.info(`Seleccionando opción: valor="${opcion.value}" · texto="${opcion.nombre}"`)
          await this.selectOption(selector, opcion.value)
          return
        }

        // Si no encontramos la opción exacta, intentamos seleccionar
        // directamente con el string de la fecha (funciona si el value coincide)
        this.logger.warn(`No se encontró "${fecha}" exacto en las opciones. Intentando selección directa...`)
        try {
          await this.selectOption(selector, fecha)
          return
        } catch {
          this.logger.warn(`Selección directa falló. Continuando con siguiente estrategia...`)
        }
      }
    }

    // ─ Intento 2: dropdown personalizado Angular ─────────────────────────────
    // Si BVC usa un componente Angular custom (sin <select> nativo), hacemos
    // clic en el elemento que muestra la fecha actual para abrir la lista,
    // luego buscamos y clicamos la opción deseada.
    this.logger.warn('No se encontró <select> nativo. Intentando dropdown personalizado...')
    await this._seleccionarFechaCustom(fecha)
  }

  /**
   * Fallback para dropdowns Angular que no usan <select> nativo.
   * Identifica el trigger por su texto visible y abre el panel de opciones.
   *
   * @param {string} fecha - 'YYYY/MM/DD'
   */
  async _seleccionarFechaCustom(fecha) {
    try {
      // Buscar el elemento que actualmente muestra una fecha (texto con /)
      // y hacer clic para abrir el dropdown
      this.logger.info('Buscando elemento que muestre la fecha actual para abrirlo...')

      // Intentar clic en el texto visible de la fecha actual en la página
      // Playwright permite selector por texto con :has-text o text=
      const abierto = await this.page.evaluate(() => {
        // Buscar cualquier elemento que sea un contenedor de fecha tipo dropdown
        const candidatos = Array.from(document.querySelectorAll('[class*="date"], [class*="period"], [class*="filter"]'))
        const trigger = candidatos.find((el) =>
          el.textContent.match(/\d{4}\/\d{2}\/\d{2}/) ||
          el.textContent.match(/\d{4} \/\d{2} \/\d{2}/)
        )
        if (trigger) {
          trigger.click()
          return trigger.className
        }
        return null
      })

      if (abierto) {
        this.logger.info(`Dropdown abierto (clase: ${abierto}). Buscando opción "${fecha}"...`)
        await this.wait(600)

        // Buscar la opción por texto en el panel desplegado
        const opcSelectors = [
          `[role="option"]:has-text("${fecha}")`,
          `[class*="option"]:has-text("${fecha}")`,
          `li:has-text("${fecha}")`,
          `span:has-text("${fecha}")`,
        ]

        for (const sel of opcSelectors) {
          if (await this.exists(sel)) {
            await this.click(sel)
            this.logger.info(`Fecha "${fecha}" seleccionada con selector: "${sel}"`)
            return
          }
        }
      }

      this.logger.warn(
        `No se pudo seleccionar la fecha "${fecha}" automáticamente.\n` +
        '  → La tabla mostrará la última fecha cargada por defecto.\n' +
        '  → Abre DevTools (F12) con HEADLESS=false para inspeccionar el dropdown.'
      )
    } catch (error) {
      this.logger.warn(`Error en selección personalizada: ${error.message}`)
    }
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
      // Capturar un extracto del HTML para ayudar a diagnosticar el problema
      await this._logHtmlDiagnostico()
      return []
    }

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
         *   "+21.66▲"   → 21.66  (el + es eliminado y parseFloat lo ignora)
         */
        const toFloat = (txt) => {
          if (!txt) return NaN
          // Eliminar todo lo que no sea dígito, punto o signo menos
          const limpio = txt.trim().replace(/[^0-9.\-]/g, '')
          return parseFloat(limpio)
        }

        // Intentar con filas del <tbody> primero, luego todas las <tr> con <td>
        let filas = Array.from(document.querySelectorAll(`${sel} tbody tr`))
        if (filas.length === 0) {
          filas = Array.from(document.querySelectorAll(`${sel} tr`))
            .filter((tr) => tr.querySelectorAll('td').length >= 4)
        }

        return filas.map((tr) => {
          const tds = Array.from(tr.querySelectorAll('td'))
          return {
            fecha:               fechaParam,
            indice:              tds[0]?.textContent.trim() ?? '',
            valorHoy:            toFloat(tds[1]?.textContent),
            valorAyer:           toFloat(tds[2]?.textContent),
            variacionAbsoluta:   toFloat(tds[3]?.textContent),
            variacionPorcentual: toFloat(tds[4]?.textContent),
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
