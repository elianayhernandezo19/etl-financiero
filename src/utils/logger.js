/**
 * logger.js
 * Logger con niveles para el sistema ETL.
 * Exporta ScraperLogger (clase con niveles) y logger (objeto simple).
 */

function timestamp() {
  return new Date().toISOString()
}

// ── Niveles de log ─────────────────────────────────────────────────────────
export const LogLevel = {
  DEBUG: 0,
  INFO:  1,
  WARN:  2,
  ERROR: 3,
}

// ── Clase para scrapers ────────────────────────────────────────────────────
export class ScraperLogger {
  /**
   * @param {string} name  - Nombre del scraper (aparece en cada línea)
   * @param {number} level - Nivel mínimo (LogLevel.DEBUG | INFO | WARN | ERROR)
   */
  constructor(name, level = LogLevel.INFO) {
    this.name  = name
    this.level = level
  }

  debug(msg) {
    if (this.level <= LogLevel.DEBUG) {
      console.log(`[${timestamp()}] DEBUG [${this.name}] ${msg}`)
    }
  }

  info(msg) {
    if (this.level <= LogLevel.INFO) {
      console.log(`[${timestamp()}] INFO  [${this.name}] ${msg}`)
    }
  }

  warn(msg) {
    if (this.level <= LogLevel.WARN) {
      console.warn(`[${timestamp()}] WARN  [${this.name}] ${msg}`)
    }
  }

  error(msg, err) {
    if (this.level <= LogLevel.ERROR) {
      console.error(`[${timestamp()}] ERROR [${this.name}] ${msg}`)
      if (err) console.error(err)
    }
  }

  success(msg) {
    if (this.level <= LogLevel.INFO) {
      console.log(`[${timestamp()}] OK    [${this.name}] ${msg}`)
    }
  }
}

// ── Logger simple (compatible con cron.job.js y app.js) ───────────────────
export const logger = {
  info:  (msg) => console.log(`[${timestamp()}] INFO  ${msg}`),
  warn:  (msg) => console.warn(`[${timestamp()}] WARN  ${msg}`),
  error: (msg) => console.error(`[${timestamp()}] ERROR ${msg}`),
}

