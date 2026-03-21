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
import { appendFileSync, mkdirSync, existsSync } from 'fs'
import { pool } from './connection.js'
import { logger, tsISO } from '../utils/logger.js'

const INSERT_QUERY = `
  INSERT INTO stock_data (symbol, date, source, open, close, high, low, volume)
  VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
  ON CONFLICT (symbol, date, source) DO NOTHING
`

/** Ruta del archivo donde se guardan los registros que fallaron al insertar */
const FAILED_LOG = 'logs/failed-inserts.ndjson'

/**
 * Escribe un registro fallido en el log NDJSON para poder reintentarlo después
 * sin tener que volver a hacer scraping.
 * Formato: una línea JSON por registro fallido.
 */
function escribirFallido(registro, source, errorMsg) {
  try {
    if (!existsSync('logs')) mkdirSync('logs', { recursive: true })
    const linea = JSON.stringify({
      ts:     tsISO(),
      source,
      symbol: registro.symbol,
      date:   registro.date,
      open:   registro.open,
      close:  registro.close,
      high:   registro.high,
      low:    registro.low,
      volume: registro.volume,
      error:  errorMsg,
    })
    appendFileSync(FAILED_LOG, linea + '\n', 'utf8')
  } catch {
    // No interrumpir el pipeline si el log de fallos falla
  }
}

export class StockRepository {

  /**
   * Inserta un lote de registros en stock_data.
   * Los registros que fallan se guardan en logs/failed-inserts.ndjson
   * para poder reintentarlos con scripts/replay-failed-inserts.js.
   *
   * @param {Array<{symbol, date, open, close, high, low, volume}>} registros
   * @param {string} source — fuente de extracción
   * @returns {Promise<{insertados: number, omitidos: number, fallidos: number}>}
   */
  async insertarRegistros(registros, source) {
    let insertados = 0
    let omitidos   = 0
    let fallidos   = 0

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
        fallidos++
        escribirFallido(r, source, err.message)
        logger.error(`INSERT fallido ${r.symbol} ${r.date} [${source}]: ${err.message}`)
      }
    }

    // Solo logear si hay algo que contar (evita spam de "0 insertados, 0 omitidos")
    if (registros.length > 0) {
      const partes = [`+${insertados} insertados`]
      if (omitidos  > 0) partes.push(`${omitidos} duplicados`)
      if (fallidos  > 0) partes.push(`${fallidos} FALLIDOS → logs/failed-inserts.ndjson`)
      logger.ok(`[${source}] ${partes.join(' | ')} (${registros.length} total)`)
    }

    return { insertados, omitidos, fallidos }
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
