/**
 * cron.job.js
 * Configura las tareas programadas con node-cron
 */
import cron from 'node-cron'
import { env } from '../config/env.config.js'
import { extractFinancialData } from '../scrapers/scraper.js'
import { pool } from '../db/connection.js'
import { logger } from '../utils/logger.js'

/**
 * Inserta los datos extraídos en PostgreSQL
 * Usa ON CONFLICT para evitar duplicados
 */
async function loadData(symbol, rows) {
  const query = `
    INSERT INTO stock_data (symbol, date, open, close, high, low, volume)
    VALUES ($1, $2, $3, $4, $5, $6, $7)
    ON CONFLICT (symbol, date) DO NOTHING
  `

  let inserted = 0
  for (const row of rows) {
    try {
      const result = await pool.query(query, [
        symbol,
        row.date,
        row.open,
        row.close,
        row.high,
        row.low,
        row.volume,
      ])
      inserted += result.rowCount
    } catch (err) {
      logger.error(`Error insertando fila (${row.date}): ${err.message}`)
    }
  }

  logger.info(`[Load] ${inserted} filas insertadas para ${symbol}`)
}

/**
 * Pipeline ETL completo: Extracción → Transformación → Carga
 */
async function runETL() {
  logger.info('════════ Inicio del pipeline ETL ════════')

  // TODO: Agregar más símbolos según necesidad
  const symbol = 'BVC'

  // E — Extracción
  const rawData = await extractFinancialData(symbol)

  if (rawData.length === 0) {
    logger.warn('No se obtuvieron datos. Finalizando pipeline.')
    return
  }

  // T — Transformación (placeholder: los datos ya vienen limpios del scraper)
  const cleanData = rawData

  // L — Carga
  await loadData(symbol, cleanData)

  logger.info('════════ Pipeline ETL finalizado ════════')
}

/**
 * Registra la tarea cron y la deja activa
 */
export function startCronJob() {
  const schedule = env.CRON_SCHEDULE
  logger.info(`Registrando tarea cron: "${schedule}"`)

  if (!cron.validate(schedule)) {
    logger.error(`Expresión cron inválida: "${schedule}"`)
    return
  }

  cron.schedule(schedule, async () => {
    logger.info('⏰ Cron disparado — ejecutando ETL…')
    await runETL()
  })

  logger.info('Tarea cron registrada. Esperando próxima ejecución…')
}

// Exportar runETL para poder ejecutarlo manualmente si se necesita
export { runETL }
