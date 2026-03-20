/**
 * app.js
 * Punto de entrada principal del sistema ETL Financiero
 *
 * Uso:
 *   npm start          → Inicia el cron y queda escuchando
 *   node app.js --now  → Ejecuta el ETL una vez de inmediato
 */
import { startCronJob, runETL } from './src/jobs/cron.job.js'
import { logger } from './src/utils/logger.js'

logger.info('╔══════════════════════════════════════╗')
logger.info('║   ETL Financiero — Modo Académico    ║')
logger.info('╚══════════════════════════════════════╝')

// Si se pasa --now como argumento, ejecutar de inmediato
const args = process.argv.slice(2)

if (args.includes('--now')) {
  logger.info('Modo inmediato (--now). Ejecutando ETL una vez…')
  runETL()
    .then(() => {
      logger.info('Ejecución inmediata completada.')
      process.exit(0)
    })
    .catch((err) => {
      logger.error(`Error fatal: ${err.message}`)
      process.exit(1)
    })
} else {
  // Modo normal: registrar cron y dejarlo esperando
  startCronJob()
}
