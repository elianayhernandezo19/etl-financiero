/**
 * logger.js
 * Utilidad mínima de logging con marcas de tiempo
 */
function timestamp() {
  return new Date().toISOString()
}

export const logger = {
  info:  (msg) => console.log(`[${timestamp()}] INFO  ${msg}`),
  warn:  (msg) => console.warn(`[${timestamp()}] WARN  ${msg}`),
  error: (msg) => console.error(`[${timestamp()}] ERROR ${msg}`),
}
