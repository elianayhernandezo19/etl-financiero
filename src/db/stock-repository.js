/**
 * stock-repository.js
 * Clase StockRepository — acceso a datos de la tabla stock_data.
 *
 * Responsabilidad única: persistir y consultar registros financieros.
 * Todas las queries usan placeholders ($1, $2, ...) para prevenir SQL injection.
 * Usa ON CONFLICT (symbol, date, source) DO NOTHING para idempotencia.
 *
 * Complejidad:
 *   - insertarRegistros(): O(n) donde n = número de registros
 *   - existeFecha():       O(1) — query con LIMIT 1
 *   - contarRegistros():   O(1) — COUNT agregado
 */
import { pool } from './connection.js'
import { logger } from '../utils/logger.js'

const INSERT_QUERY = `
  INSERT INTO stock_data (symbol, date, source, open, close, high, low, volume)
  VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
  ON CONFLICT (symbol, date, source) DO NOTHING
`

export class StockRepository {

  /**
   * Inserta un lote de registros en stock_data.
   * @param {Array<{symbol, date, open, close, high, low, volume}>} registros
   * @param {string} source — fuente de extracción: 'bvc-local' | 'bvc-global' | 'yahoo-finance' | 'bvc-indices'
   * @returns {Promise<{insertados: number, omitidos: number}>}
   */
  async insertarRegistros(registros, source) {
    let insertados = 0
    let omitidos = 0

    for (const r of registros) {
      try {
        const result = await pool.query(INSERT_QUERY, [
          r.symbol,
          r.date,
          source,
          r.open,
          r.close,
          r.high,
          r.low,
          r.volume,
        ])
        if (result.rowCount > 0) {
          insertados++
        } else {
          omitidos++
        }
      } catch (err) {
        logger.error(`Error insertando ${r.symbol} ${r.date} [${source}]: ${err.message}`)
        omitidos++
      }
    }

    logger.info(`[Repository] ${source}: ${insertados} insertados, ${omitidos} omitidos (de ${registros.length} total)`)
    return { insertados, omitidos }
  }

  /**
   * Verifica si ya existe un registro para un símbolo y fecha dados.
   * @param {string} symbol
   * @param {string} fechaISO — formato 'YYYY-MM-DD'
   * @param {string} [source] — si se omite, busca en cualquier fuente
   * @returns {Promise<boolean>}
   */
  async existeFecha(symbol, fechaISO, source) {
    try {
      let query, params
      if (source) {
        query = 'SELECT 1 FROM stock_data WHERE symbol = $1 AND date = $2 AND source = $3 LIMIT 1'
        params = [symbol, fechaISO, source]
      } else {
        query = 'SELECT 1 FROM stock_data WHERE symbol = $1 AND date = $2 LIMIT 1'
        params = [symbol, fechaISO]
      }
      const result = await pool.query(query, params)
      return result.rowCount > 0
    } catch (err) {
      logger.error(`Error verificando existencia ${symbol} ${fechaISO}: ${err.message}`)
      return false
    }
  }

  /**
   * Obtiene el conjunto de fechas ya cargadas para un símbolo.
   * @param {string} symbol
   * @param {string} [source]
   * @returns {Promise<Set<string>>}
   */
  async obtenerFechasCargadas(symbol, source) {
    try {
      let query, params
      if (source) {
        query = 'SELECT DISTINCT date::text FROM stock_data WHERE symbol = $1 AND source = $2 ORDER BY date'
        params = [symbol, source]
      } else {
        query = 'SELECT DISTINCT date::text FROM stock_data WHERE symbol = $1 ORDER BY date'
        params = [symbol]
      }
      const result = await pool.query(query, params)
      return new Set(result.rows.map(r => r.date))
    } catch (err) {
      logger.error(`Error obteniendo fechas de ${symbol}: ${err.message}`)
      return new Set()
    }
  }

  /**
   * Cuenta registros totales, opcionalmente filtrado por símbolo.
   * @param {string} [symbol]
   * @returns {Promise<number>}
   */
  async contarRegistros(symbol) {
    try {
      let query, params
      if (symbol) {
        query = 'SELECT COUNT(*)::int AS total FROM stock_data WHERE symbol = $1'
        params = [symbol]
      } else {
        query = 'SELECT COUNT(*)::int AS total FROM stock_data'
        params = []
      }
      const result = await pool.query(query, params)
      return result.rows[0].total
    } catch (err) {
      logger.error(`Error contando registros: ${err.message}`)
      return 0
    }
  }

  /**
   * Resumen de registros agrupados por fuente de extracción.
   * Útil para auditoría y el email de resumen.
   * @returns {Promise<Array<{source: string, registros: number, inicio: string, fin: string}>>}
   */
  async resumenPorFuente() {
    try {
      const result = await pool.query(`
        SELECT source,
               COUNT(*)::int AS registros,
               MIN(date)::text AS inicio,
               MAX(date)::text AS fin
        FROM stock_data
        GROUP BY source
        ORDER BY source
      `)
      return result.rows
    } catch (err) {
      logger.error(`Error obteniendo resumen por fuente: ${err.message}`)
      return []
    }
  }
}
