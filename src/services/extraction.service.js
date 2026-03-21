/**
 * extraction.service.js
 * Clase ExtractionService — orquesta los scrapers para extraer datos financieros.
 *
 * Principio SOLID:
 *   - S: Solo se encarga de extraer datos (no inserta en BD ni envía emails)
 *   - D: Recibe los scrapers como dependencias inyectadas (Dependency Inversion)
 *
 * Complejidad:
 *   - extraerBvcPorFecha(): O(n + m) — n filas local, m filas global
 *   - extraerEtfsPorRango(): O(S × d) — S símbolos × d días
 *   - extraerIndicesPorFecha(): O(n) — n filas de índices
 */
import { logger } from '../utils/logger.js'

export class ExtractionService {

  /**
   * @param {object} deps — scrapers inyectados
   * @param {import('../scrapers/bvc-acciones.scraper.js').BvcAccionesScraper} deps.bvcAccionesScraper
   * @param {import('../scrapers/bvc-indices.scraper.js').BvcIndicesScraper} deps.bvcIndicesScraper
   * @param {import('../scrapers/yahoo-etf.scraper.js').YahooEtfScraper} deps.yahooEtfScraper
   */
  constructor({ bvcAccionesScraper, bvcIndicesScraper, yahooEtfScraper }) {
    this.bvcAcciones = bvcAccionesScraper
    this.bvcIndices = bvcIndicesScraper
    this.yahooEtf = yahooEtfScraper
  }

  /**
   * Extrae datos de BVC (Mercado Local + Mercado Global Colombiano) para una fecha.
   * Retorna los datos con su source asignado, listos para insertar.
   *
   * @param {string} fecha — formato 'YYYY/MM/DD' (como lo espera el scraper BVC)
   * @returns {Promise<{local: {source, registros}, global: {source, registros}, errores: Array}>}
   */
  async extraerBvcPorFecha(fecha) {
    const resultado = {
      local: { source: 'bvc-local', registros: [] },
      global: { source: 'bvc-global', registros: [] },
      errores: [],
    }

    try {
      logger.info(`[Extraction] Extrayendo BVC para ${fecha}...`)
      const datos = await this.bvcAcciones.extraerPorFecha(fecha)

      resultado.local.registros = datos.local.formatted || []
      resultado.global.registros = (datos.global.formatted || []).map(r => ({
        ...r,
        // MGC no tiene O/H/L — se asigna close a todos
        open: r.open ?? r.close,
        high: r.high ?? r.close,
        low: r.low ?? r.close,
      }))

      logger.info(`[Extraction] BVC local: ${resultado.local.registros.length} registros`)
      logger.info(`[Extraction] BVC global: ${resultado.global.registros.length} registros`)
    } catch (err) {
      logger.error(`[Extraction] Error extrayendo BVC: ${err.message}`)
      resultado.errores.push({ source: 'bvc-local/bvc-global', mensaje: err.message })
    }

    return resultado
  }

  /**
   * Extrae datos de Yahoo Finance para todos los ETFs del portafolio.
   * Para un rango de fechas (por defecto desde 2021-01-01 hasta hoy).
   *
   * @param {string} [desde] — formato 'YYYY-MM-DD'
   * @param {string} [hasta] — formato 'YYYY-MM-DD'
   * @returns {Promise<{source, registros: Array, errores: Array}>}
   */
  async extraerEtfsPorRango(desde, hasta) {
    const resultado = {
      source: 'yahoo-finance',
      registros: [],
      errores: [],
    }

    try {
      logger.info(`[Extraction] Extrayendo ETFs Yahoo Finance...`)
      const portafolio = await this.yahooEtf.extraerPortafolio(desde, hasta)

      // Aplanar todos los ETFs en un solo array de registros
      for (const [symbol, datos] of Object.entries(portafolio)) {
        const formatted = datos.formatted || []
        resultado.registros.push(...formatted)
        logger.info(`[Extraction] Yahoo ${symbol}: ${formatted.length} registros`)
      }

      logger.info(`[Extraction] Yahoo Finance total: ${resultado.registros.length} registros`)
    } catch (err) {
      logger.error(`[Extraction] Error extrayendo ETFs: ${err.message}`)
      resultado.errores.push({ source: 'yahoo-finance', mensaje: err.message })
    }

    return resultado
  }

  /**
   * Extrae datos de un solo ETF para una fecha específica.
   * Útil para ejecución diaria (no necesita todo el rango histórico).
   *
   * @param {string} fecha — formato 'YYYY-MM-DD'
   * @returns {Promise<{source, registros: Array, errores: Array}>}
   */
  async extraerEtfsPorFecha(fecha) {
    // Yahoo Finance requiere un rango — usamos el mismo día como inicio y fin
    return this.extraerEtfsPorRango(fecha, fecha)
  }

  /**
   * Extrae los índices accionarios de BVC para una fecha.
   *
   * @param {string} fecha — formato 'YYYY/MM/DD'
   * @returns {Promise<{source, registros: Array, errores: Array}>}
   */
  async extraerIndicesPorFecha(fecha) {
    const resultado = {
      source: 'bvc-indices',
      registros: [],
      errores: [],
    }

    try {
      logger.info(`[Extraction] Extrayendo índices BVC para ${fecha}...`)
      const indices = await this.bvcIndices.extraerPorFecha(fecha)

      // Transformar al formato stock_data
      resultado.registros = indices.map(idx => ({
        symbol: idx.indice,
        date: idx.fecha,
        open: idx.valorHoy,
        close: idx.valorHoy,
        high: idx.valorHoy,
        low: idx.valorHoy,
        volume: 0,
      }))

      // Conservar datos crudos para el resumen financiero diario
      // (incluye variacionPorcentual que no cabe en stock_data)
      resultado.indicesRaw = indices

      logger.info(`[Extraction] Índices BVC: ${resultado.registros.length} registros`)
    } catch (err) {
      logger.error(`[Extraction] Error extrayendo índices: ${err.message}`)
      resultado.errores.push({ source: 'bvc-indices', mensaje: err.message })
    }

    return resultado
  }
}
