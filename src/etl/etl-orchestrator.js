/**
 * etl-orchestrator.js
 * Clase EtlOrchestrator — pipeline principal del sistema ETL.
 *
 * Conecta: ExtractionService → StockRepository → EmailService
 * Usa TradingCalendar para saber qué días son hábiles.
 *
 * Principios SOLID:
 *   - S: Solo orquesta el flujo ETL (no extrae, no persiste, no envía emails directamente)
 *   - D: Todas las dependencias se inyectan en el constructor
 *
 * Modos de ejecución:
 *   - ejecutarFecha(fecha)    — un solo día
 *   - ejecutarRango(desde, hasta) — rango de fechas
 *   - ejecutarBackfill()      — histórico completo secuencial desde 2021-01-01
 *   - ejecutarBackfillParalelo(N, factory) — backfill con N workers concurrentes
 *   - ejecutarDiario()        — día hábil anterior (para cron)
 *
 * Complejidad:
 *   - ejecutarFecha(): O(n) donde n = registros extraídos
 *   - ejecutarRango(): O(D × n) donde D = días bursátiles en el rango
 *   - ejecutarBackfill(): O(D × n) donde D = ~1250 días bursátiles (5 años)
 *   - ejecutarBackfillParalelo(N): O((D/N) × n) — N workers concurrentes
 */
import { MERCADO } from '../calendar/index.js'
import { logger } from '../utils/logger.js'

export class EtlOrchestrator {

  /**
   * @param {object} deps — dependencias inyectadas
   * @param {import('../services/extraction.service.js').ExtractionService} deps.extractionService
   * @param {import('../db/stock-repository.js').StockRepository} deps.stockRepository
   * @param {import('../calendar/trading-calendar.js').TradingCalendar} deps.tradingCalendar
   * @param {import('../notifications/email.service.js').EmailService} deps.emailService
   */
  constructor({ extractionService, stockRepository, tradingCalendar, emailService }) {
    this.extraction = extractionService
    this.repository = stockRepository
    this.calendar = tradingCalendar
    this.email = emailService
  }

  /**
   * Ejecuta el ETL para una fecha específica.
   * Extrae BVC (local + global) + índices + ETFs Yahoo, inserta en BD y envía email.
   *
   * @param {string} fechaISO     — formato 'YYYY-MM-DD'
   * @param {object} [opciones]
   * @param {string} [opciones.modo='fecha']            — modo reportado en el email
   * @param {boolean} [opciones.incluirFinanciero=false] — agrega resumen de rendimientos (solo modo diario)
   * @returns {Promise<object>} — resumen de la ejecución
   */
  async ejecutarFecha(fechaISO, opciones = {}) {
    const inicio = Date.now()
    const modo = opciones.modo ?? 'fecha'
    const incluirFinanciero = opciones.incluirFinanciero ?? false

    logger.info(`════════ ETL Fecha: ${fechaISO} ════════`)

    const fuentes = []
    const errores = []

    // Variables para el resumen financiero (solo cuando incluirFinanciero=true)
    let _regBvcLocal = []
    let _regYahoo    = []
    let _indicesRaw  = []

    // Convertir formato para BVC: 'YYYY-MM-DD' → 'YYYY/MM/DD'
    const fechaBVC = fechaISO.replace(/-/g, '/')

    // ── 1. BVC Mercado Local + Global ──────────────────────────────────
    if (this.calendar.esDiaBursatilColombia(fechaISO)) {
      const bvc = await this.extraction.extraerBvcPorFecha(fechaBVC)
      errores.push(...bvc.errores)

      // Insertar Mercado Local
      if (bvc.local.registros.length > 0) {
        if (incluirFinanciero) _regBvcLocal = bvc.local.registros
        const resLocal = await this.repository.insertarRegistros(bvc.local.registros, bvc.local.source)
        fuentes.push({
          source: bvc.local.source,
          extraidos: bvc.local.registros.length,
          insertados: resLocal.insertados,
          omitidos: resLocal.omitidos,
        })
      }

      // Insertar Mercado Global Colombiano
      if (bvc.global.registros.length > 0) {
        const resGlobal = await this.repository.insertarRegistros(bvc.global.registros, bvc.global.source)
        fuentes.push({
          source: bvc.global.source,
          extraidos: bvc.global.registros.length,
          insertados: resGlobal.insertados,
          omitidos: resGlobal.omitidos,
        })
      }

      // ── 2. Índices BVC ─────────────────────────────────────────────────
      const indices = await this.extraction.extraerIndicesPorFecha(fechaBVC)
      errores.push(...indices.errores)

      if (incluirFinanciero && indices.indicesRaw) _indicesRaw = indices.indicesRaw

      if (indices.registros.length > 0) {
        const resIdx = await this.repository.insertarRegistros(indices.registros, indices.source)
        fuentes.push({
          source: indices.source,
          extraidos: indices.registros.length,
          insertados: resIdx.insertados,
          omitidos: resIdx.omitidos,
        })
      }
    } else {
      logger.info(`[ETL] ${fechaISO} no es día bursátil en Colombia — omitiendo BVC`)
    }

    // ── 3. Yahoo Finance ETFs ──────────────────────────────────────────
    if (this.calendar.esDiaBursatilUSA(fechaISO)) {
      const etfs = await this.extraction.extraerEtfsPorFecha(fechaISO)
      errores.push(...etfs.errores)

      if (incluirFinanciero) _regYahoo = etfs.registros

      if (etfs.registros.length > 0) {
        const resEtf = await this.repository.insertarRegistros(etfs.registros, etfs.source)
        fuentes.push({
          source: etfs.source,
          extraidos: etfs.registros.length,
          insertados: resEtf.insertados,
          omitidos: resEtf.omitidos,
        })
      }
    } else {
      logger.info(`[ETL] ${fechaISO} no es día bursátil en USA — omitiendo Yahoo Finance`)
    }

    // ── Resumen y notificación ─────────────────────────────────────────
    const resumen = {
      modo,
      fecha: fechaISO,
      duracionMs: Date.now() - inicio,
      fuentes,
      errores,
      ...(incluirFinanciero
        ? { datosFinancieros: this._construirDatosFinancieros(_regBvcLocal, _regYahoo, _indicesRaw) }
        : {}),
    }

    await this.email.enviarResumenETL(resumen)

    this._logResumen(resumen)
    return resumen
  }

  /**
   * Ejecuta el ETL para un rango de fechas.
   * Itera solo los días bursátiles (Colombia) del rango.
   *
   * @param {string} desde — formato 'YYYY-MM-DD'
   * @param {string} hasta — formato 'YYYY-MM-DD'
   * @returns {Promise<object>} — resumen consolidado
   */
  async ejecutarRango(desde, hasta) {
    const inicio = Date.now()
    logger.info(`════════ ETL Rango: ${desde} → ${hasta} ════════`)

    // Generar todos los días bursátiles de Colombia en el rango
    // (Colombia es el mercado "principal" — Yahoo se ejecuta condicionalmente)
    const diasCO = this.calendar.generarDiasBursatiles(desde, hasta, MERCADO.COLOMBIA)
    const diasUSA = new Set(this.calendar.generarDiasBursatiles(desde, hasta, MERCADO.USA))

    logger.info(`[ETL] ${diasCO.length} días bursátiles Colombia, ${diasUSA.size} días USA en el rango`)

    const fuentesAcumuladas = {}
    const erroresAcumulados = []

    for (const fechaISO of diasCO) {
      logger.info(`── Procesando ${fechaISO} ──`)

      const fechaBVC = fechaISO.replace(/-/g, '/')

      // BVC Local + Global + Índices (siempre — es día CO)
      try {
        const bvc = await this.extraction.extraerBvcPorFecha(fechaBVC)
        erroresAcumulados.push(...bvc.errores)
        await this._acumularFuente(fuentesAcumuladas, bvc.local.source, bvc.local.registros)
        await this._acumularFuente(fuentesAcumuladas, bvc.global.source, bvc.global.registros)

        const indices = await this.extraction.extraerIndicesPorFecha(fechaBVC)
        erroresAcumulados.push(...indices.errores)
        await this._acumularFuente(fuentesAcumuladas, indices.source, indices.registros)
      } catch (err) {
        logger.error(`[ETL] Error en BVC ${fechaISO}: ${err.message}`)
        erroresAcumulados.push({ source: 'bvc', mensaje: `${fechaISO}: ${err.message}` })
      }

      // Yahoo ETFs (solo si es día USA)
      if (diasUSA.has(fechaISO)) {
        try {
          const etfs = await this.extraction.extraerEtfsPorFecha(fechaISO)
          erroresAcumulados.push(...etfs.errores)
          await this._acumularFuente(fuentesAcumuladas, etfs.source, etfs.registros)
        } catch (err) {
          logger.error(`[ETL] Error en Yahoo ${fechaISO}: ${err.message}`)
          erroresAcumulados.push({ source: 'yahoo-finance', mensaje: `${fechaISO}: ${err.message}` })
        }
      }
    }

    // Días USA que no son días CO (ej: festivo colombiano pero día hábil USA)
    for (const fechaISO of diasUSA) {
      if (!diasCO.includes(fechaISO)) {
        logger.info(`── Procesando Yahoo-only ${fechaISO} ──`)
        try {
          const etfs = await this.extraction.extraerEtfsPorFecha(fechaISO)
          erroresAcumulados.push(...etfs.errores)
          await this._acumularFuente(fuentesAcumuladas, etfs.source, etfs.registros)
        } catch (err) {
          logger.error(`[ETL] Error en Yahoo ${fechaISO}: ${err.message}`)
          erroresAcumulados.push({ source: 'yahoo-finance', mensaje: `${fechaISO}: ${err.message}` })
        }
      }
    }

    const resumen = {
      modo: 'rango',
      fecha: `${desde} → ${hasta}`,
      duracionMs: Date.now() - inicio,
      fuentes: Object.values(fuentesAcumuladas),
      errores: erroresAcumulados,
    }

    await this.email.enviarResumenETL(resumen)

    this._logResumen(resumen)
    return resumen
  }

  /**
   * Backfill histórico completo desde 2021-01-01 hasta ayer.
   * Extrae Yahoo Finance por rango completo (eficiente) y BVC día a día.
   *
   * @returns {Promise<object>} — resumen consolidado
   */
  async ejecutarBackfill() {
    const inicio = Date.now()
    const desde = '2021-01-01'
    const hoy = new Date()
    hoy.setDate(hoy.getDate() - 1)
    const hasta = this._formatISO(hoy)

    logger.info(`════════ ETL Backfill: ${desde} → ${hasta} ════════`)

    const fuentesAcumuladas = {}
    const erroresAcumulados = []

    // ── Paso 1: Yahoo Finance en bloque (es más eficiente por rango) ───
    logger.info('[ETL] Paso 1/2: Extrayendo Yahoo Finance (rango completo)...')
    try {
      const etfs = await this.extraction.extraerEtfsPorRango(desde, hasta)
      erroresAcumulados.push(...etfs.errores)
      await this._acumularFuente(fuentesAcumuladas, etfs.source, etfs.registros)
    } catch (err) {
      logger.error(`[ETL] Error en Yahoo backfill: ${err.message}`)
      erroresAcumulados.push({ source: 'yahoo-finance', mensaje: err.message })
    }

    // ── Paso 2: BVC día a día (Colombia) ───────────────────────────────
    logger.info('[ETL] Paso 2/2: Extrayendo BVC día a día...')
    const diasCO = this.calendar.generarDiasBursatiles(desde, hasta, MERCADO.COLOMBIA)
    logger.info(`[ETL] ${diasCO.length} días bursátiles Colombia a procesar`)

    for (let i = 0; i < diasCO.length; i++) {
      const fechaISO = diasCO[i]
      const fechaBVC = fechaISO.replace(/-/g, '/')

      if ((i + 1) % 50 === 0 || i === 0) {
        logger.info(`[ETL] Progreso BVC: ${i + 1}/${diasCO.length} (${fechaISO})`)
      }

      try {
        const bvc = await this.extraction.extraerBvcPorFecha(fechaBVC)
        erroresAcumulados.push(...bvc.errores)
        await this._acumularFuente(fuentesAcumuladas, bvc.local.source, bvc.local.registros)
        await this._acumularFuente(fuentesAcumuladas, bvc.global.source, bvc.global.registros)

        const indices = await this.extraction.extraerIndicesPorFecha(fechaBVC)
        erroresAcumulados.push(...indices.errores)
        await this._acumularFuente(fuentesAcumuladas, indices.source, indices.registros)
      } catch (err) {
        logger.error(`[ETL] Error BVC ${fechaISO}: ${err.message}`)
        erroresAcumulados.push({ source: 'bvc', mensaje: `${fechaISO}: ${err.message}` })
      }
    }

    const resumen = {
      modo: 'backfill',
      fecha: `${desde} → ${hasta}`,
      duracionMs: Date.now() - inicio,
      fuentes: Object.values(fuentesAcumuladas),
      errores: erroresAcumulados,
    }

    await this.email.enviarResumenETL(resumen)

    this._logResumen(resumen)
    return resumen
  }

  /**
   * Ejecuta el ETL del día hábil anterior (para cron diario).
   *
   * @returns {Promise<object>} — resumen de la ejecución
   */
  async ejecutarDiario() {
    const hoyISO = this._formatISO(new Date())
    // Buscar el día bursátil anterior en Colombia
    const fechaAnterior = this.calendar.anteriorDiaBursatil(hoyISO, MERCADO.COLOMBIA)

    logger.info(`[ETL] Modo diario — procesando ${fechaAnterior} (día bursátil anterior)`)
    return this.ejecutarFecha(fechaAnterior, { modo: 'diario', incluirFinanciero: true })
  }


  /**
   * Acumula resultados por fuente e inserta en BD.
   */
  async _acumularFuente(acumulador, source, registros) {
    if (!registros || registros.length === 0) return

    const res = await this.repository.insertarRegistros(registros, source)

    if (!acumulador[source]) {
      acumulador[source] = { source, extraidos: 0, insertados: 0, omitidos: 0 }
    }
    acumulador[source].extraidos += registros.length
    acumulador[source].insertados += res.insertados
    acumulador[source].omitidos += res.omitidos
  }

  _logResumen(resumen) {
    const total = resumen.fuentes.reduce((s, f) => s + f.insertados, 0)
    const duracion = this._formatearDuracion(resumen.duracionMs)
    logger.info(`════════ ETL completado (${resumen.modo}) — ${total} registros — ${duracion} ════════`)
  }

  /**
   * Construye el objeto datosFinancieros para el resumen financiero diario.
   * Calcula rendimiento diario = (close - open) / open * 100.
   * Complejidad: O(n) donde n = total de registros del día.
   *
   * @param {Array} regBvcLocal  — registros BVC Mercado Local
   * @param {Array} regYahoo     — registros Yahoo Finance ETFs
   * @param {Array} indicesRaw   — datos crudos del scraper de índices (con variacionPorcentual)
   */
  _construirDatosFinancieros(regBvcLocal, regYahoo, indicesRaw) {
    const calcRend = (r) => r.open > 0 ? (r.close - r.open) / r.open * 100 : null

    const accionesPerf = regBvcLocal
      .filter(r => r.open > 0)
      .map(r => ({
        symbol:      r.symbol,
        close:       r.close,
        rendimiento: calcRend(r),
        volume:      r.volume,
      }))
      .sort((a, b) => b.rendimiento - a.rendimiento)

    const etfPerf = regYahoo
      .filter(r => r.open > 0)
      .map(r => ({
        symbol:      r.symbol,
        close:       r.close,
        rendimiento: calcRend(r),
      }))
      .sort((a, b) => b.rendimiento - a.rendimiento)

    const indicesPerf = (indicesRaw || []).map(idx => ({
      nombre:    idx.indice,
      valor:     idx.valorHoy,
      variacion: idx.variacionPorcentual ?? 0,
    }))

    return { accionesPerf, etfPerf, indicesPerf }
  }

  _formatISO(date) {
    const y = date.getFullYear()
    const m = String(date.getMonth() + 1).padStart(2, '0')
    const d = String(date.getDate()).padStart(2, '0')
    return `${y}-${m}-${d}`
  }

  _formatearDuracion(ms) {
    if (ms < 1000) return `${ms}ms`
    const seg = Math.floor(ms / 1000)
    const min = Math.floor(seg / 60)
    const segRestantes = seg % 60
    if (min === 0) return `${seg}s`
    return `${min}m ${segRestantes}s`
  }
}
