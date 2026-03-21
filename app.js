/**
 * app.js
 * Punto de entrada principal del sistema ETL Financiero.
 *
 * Composición raíz: instancia todas las dependencias y las conecta.
 * Luego delega la ejecución al orquestador según el modo CLI elegido.
 *
 * Uso:
 *   npm start                              → Inicia el cron (scheduler)
 *   node app.js --now                      → Ejecuta ETL del día anterior
 *   node app.js --fecha 2026/03/20         → Ejecuta ETL para una fecha
 *   node app.js --rango 2026/03/17 2026/03/21  → Ejecuta ETL para un rango
 *   node app.js --backfill                 → Backfill histórico desde 2021-01-01
 *   node app.js --backfill-paralelo 5      → Backfill con 5 workers en paralelo
 */
import { env } from './src/config/env.config.js'
import { logger } from './src/utils/logger.js'

// ── Dependencias ──
import { TradingCalendar } from './src/calendar/index.js'
import { StockRepository } from './src/db/index.js'
import { EmailService } from './src/notifications/index.js'
import { ExtractionService } from './src/services/index.js'
import { EtlOrchestrator } from './src/etl/index.js'
import { startCronJob } from './src/jobs/cron.job.js'

// ── Scrapers ──
import { BvcAccionesScraper } from './src/scrapers/bvc-acciones.scraper.js'
import { BvcIndicesScraper } from './src/scrapers/bvc-indices.scraper.js'
import { YahooEtfScraper } from './src/scrapers/yahoo-etf.scraper.js'

// ══════════════════════════════════════════════════════════════════════════
// Composición raíz — instanciar todas las dependencias
// ══════════════════════════════════════════════════════════════════════════

const tradingCalendar = new TradingCalendar()
const stockRepository = new StockRepository()

const emailService = new EmailService({
  host:   env.MAIL_HOST,
  port:   env.MAIL_PORT,
  secure: env.MAIL_SECURE,
  user:   env.MAIL_USER,
  pass:   env.MAIL_PASS,
  from:   env.MAIL_FROM,
  to:     env.MAIL_TO,
})

const bvcAccionesScraper = new BvcAccionesScraper({ headless: env.HEADLESS })
const bvcIndicesScraper = new BvcIndicesScraper({ headless: env.HEADLESS })
const yahooEtfScraper = new YahooEtfScraper()

const extractionService = new ExtractionService({
  bvcAccionesScraper,
  bvcIndicesScraper,
  yahooEtfScraper,
})

const orchestrator = new EtlOrchestrator({
  extractionService,
  stockRepository,
  tradingCalendar,
  emailService,
})

// ══════════════════════════════════════════════════════════════════════════
// CLI — parsear argumentos
// ══════════════════════════════════════════════════════════════════════════

const args = process.argv.slice(2)

function mostrarAyuda() {
  console.log(`
  ETL Financiero — Sistema académico UQ

  Uso:
    node app.js                              Inicia el cron (modo scheduler)
    node app.js --now                        Ejecuta ETL del día hábil anterior
    node app.js --fecha 2026/03/20           Ejecuta ETL para una fecha específica
    node app.js --rango 2026/03/17 2026/03/21  Ejecuta ETL para un rango de fechas
    node app.js --backfill                   Backfill histórico desde 2021-01-01 (secuencial)
    node app.js --backfill-paralelo 5        Backfill con N workers en paralelo
    node app.js --help                       Muestra esta ayuda
  `)
}

/**
 * Normaliza una fecha de entrada al formato ISO 'YYYY-MM-DD'.
 * Acepta: '2026/03/20', '2026-03-20'
 */
function normalizarFecha(str) {
  return str.replace(/\//g, '-')
}

async function main() {
  logger.info('╔══════════════════════════════════════╗')
  logger.info('║   ETL Financiero — Modo Académico    ║')
  logger.info('╚══════════════════════════════════════╝')

  try {
    // ── --help ──
    if (args.includes('--help') || args.includes('-h')) {
      mostrarAyuda()
      process.exit(0)
    }

    // ── --fecha YYYY/MM/DD ──
    const idxFecha = args.indexOf('--fecha')
    if (idxFecha !== -1) {
      const fecha = args[idxFecha + 1]
      if (!fecha) {
        logger.error('Falta la fecha. Uso: node app.js --fecha 2026/03/20')
        process.exit(1)
      }
      const fechaISO = normalizarFecha(fecha)
      logger.info(`Modo fecha única: ${fechaISO}`)
      await orchestrator.ejecutarFecha(fechaISO)
      process.exit(0)
    }

    // ── --rango YYYY/MM/DD YYYY/MM/DD ──
    const idxRango = args.indexOf('--rango')
    if (idxRango !== -1) {
      const desde = args[idxRango + 1]
      const hasta = args[idxRango + 2]
      if (!desde || !hasta) {
        logger.error('Faltan fechas. Uso: node app.js --rango 2026/03/17 2026/03/21')
        process.exit(1)
      }
      const desdeISO = normalizarFecha(desde)
      const hastaISO = normalizarFecha(hasta)
      logger.info(`Modo rango: ${desdeISO} → ${hastaISO}`)
      await orchestrator.ejecutarRango(desdeISO, hastaISO)
      process.exit(0)
    }

    // ── --backfill ──
    if (args.includes('--backfill') && !args.includes('--backfill-paralelo')) {
      logger.info('Modo backfill histórico secuencial (2021-01-01 → ayer)')
      await orchestrator.ejecutarBackfill()
      process.exit(0)
    }

    // ── --backfill-paralelo N ──
    const idxParalelo = args.indexOf('--backfill-paralelo')
    if (idxParalelo !== -1) {
      const n = parseInt(args[idxParalelo + 1]) || 3
      const workers = Math.min(Math.max(n, 1), 15) // entre 1 y 15
      logger.info(`Modo backfill PARALELO (${workers} workers)`)

      // Factory: crea un ExtractionService con scrapers independientes por worker
      const crearExtraction = () => new ExtractionService({
        bvcAccionesScraper: new BvcAccionesScraper({ headless: true }),
        bvcIndicesScraper:  new BvcIndicesScraper({ headless: true }),
        yahooEtfScraper:    new YahooEtfScraper(),
      })

      await orchestrator.ejecutarBackfillParalelo(workers, crearExtraction)
      process.exit(0)
    }

    // ── --now ──
    if (args.includes('--now')) {
      logger.info('Modo inmediato (--now). Ejecutando ETL del día anterior…')
      await orchestrator.ejecutarDiario()
      process.exit(0)
    }

    // ── Modo cron (por defecto) ──
    startCronJob(orchestrator)

  } catch (err) {
    logger.error(`Error fatal: ${err.message}`)
    process.exit(1)
  }
}

main()
