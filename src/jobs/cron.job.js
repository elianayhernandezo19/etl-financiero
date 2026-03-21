/**
 * cron.job.js
 * Wrapper delgado para node-cron.
 *
 * Solo registra la tarea programada y delega al orquestador.
 * Toda la lógica de extracción, carga y notificación está en EtlOrchestrator.
 */
import cron from 'node-cron'
import { env } from '../config/env.config.js'
import { logger } from '../utils/logger.js'

/**
 * Registra la tarea cron que ejecuta el ETL diario.
 * @param {import('../etl/etl-orchestrator.js').EtlOrchestrator} orchestrator
 */
export function startCronJob(orchestrator) {
  const schedule = env.CRON_SCHEDULE
  logger.info(`Registrando tarea cron: "${schedule}"`)

  if (!cron.validate(schedule)) {
    logger.error(`Expresión cron inválida: "${schedule}"`)
    return
  }

  cron.schedule(schedule, async () => {
    logger.info('⏰ Cron disparado — ejecutando ETL diario…')
    try {
      await orchestrator.ejecutarDiario()
    } catch (err) {
      logger.error(`Error en ejecución cron: ${err.message}`)
    }
  })

  logger.info('Tarea cron registrada. Esperando próxima ejecución…')
}
