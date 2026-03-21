/**
 * logger.js
 * Logger con niveles para el sistema ETL.
 * Exporta ScraperLogger (clase con niveles) y logger (objeto simple).
 *
 * Niveles:
 *   DEBUG  → pasos internos del scraper (solo visible en modo debug)
 *   INFO   → eventos clave del flujo ETL
 *   WARN   → situaciones inesperadas pero manejables
 *   ERROR  → fallos que se deben revisar
 *   OK/SUCCESS → operaciones completadas con éxito
 */

// ── Colores ANSI ──────────────────────────────────────────────────────────
const C = {
  reset:  '\x1b[0m',
  gray:   '\x1b[90m',
  cyan:   '\x1b[36m',
  yellow: '\x1b[33m',
  red:    '\x1b[31m',
  green:  '\x1b[32m',
  blue:   '\x1b[34m',
  bold:   '\x1b[1m',
}

/** Timestamp corto HH:MM:SS para la consola */
function ts() {
  const d = new Date()
  const hh = String(d.getHours()).padStart(2, '0')
  const mm = String(d.getMinutes()).padStart(2, '0')
  const ss = String(d.getSeconds()).padStart(2, '0')
  return `${hh}:${mm}:${ss}`
}

/** Timestamp ISO completo para archivos de log */
function tsISO() {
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
      console.log(`${C.gray}${ts()} DBG  [${this.name}] ${msg}${C.reset}`)
    }
  }

  info(msg) {
    if (this.level <= LogLevel.INFO) {
      console.log(`${C.cyan}${ts()} INFO${C.reset} [${this.name}] ${msg}`)
    }
  }

  warn(msg) {
    if (this.level <= LogLevel.WARN) {
      console.warn(`${C.yellow}${ts()} WARN [${this.name}] ${msg}${C.reset}`)
    }
  }

  error(msg, err) {
    if (this.level <= LogLevel.ERROR) {
      console.error(`${C.red}${ts()} ERR  [${this.name}] ${msg}${C.reset}`)
      if (err?.stack) console.error(`${C.gray}${err.stack}${C.reset}`)
    }
  }

  success(msg) {
    if (this.level <= LogLevel.INFO) {
      console.log(`${C.green}${ts()} OK   [${this.name}] ${msg}${C.reset}`)
    }
  }
}

// ── Logger simple (compatible con cron.job.js, app.js y orchestrator) ─────
export const logger = {
  debug: (msg) => {},   // silencioso en producción
  info:  (msg) => console.log(`${C.cyan}${ts()} INFO${C.reset}  ${msg}`),
  warn:  (msg) => console.warn(`${C.yellow}${ts()} WARN  ${msg}${C.reset}`),
  error: (msg) => console.error(`${C.red}${ts()} ERR   ${msg}${C.reset}`),
  ok:    (msg) => console.log(`${C.green}${ts()} OK    ${msg}${C.reset}`),
  /**
   * Log con prefijo de worker — muestra claramente qué worker habla.
   * @param {number} id       - número de worker (1-based)
   * @param {number} total    - total de workers
   * @param {string} msg
   */
  worker: (id, total, msg) =>
    console.log(`${C.blue}${ts()} W${String(id).padStart(2,'0')}/${total}${C.reset}  ${msg}`),
}

export { tsISO }

