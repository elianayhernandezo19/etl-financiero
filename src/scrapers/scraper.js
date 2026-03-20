/**
 * scraper.js
 * Módulo de extracción (E del ETL) usando Playwright
 *
 * Principios de scraping ético aplicados:
 *  - Tiempos de espera entre acciones (throttle)
 *  - No se saltan captchas ni logins privados
 *  - Solo se accede a datos públicos de libre acceso
 *
 * ──────────────────────────────────────────────────
 *  TODO (para el estudiante):
 *  Reemplazar la lógica de ejemplo con selectores
 *  reales del portal financiero elegido
 * ──────────────────────────────────────────────────
 */
import { chromium } from 'playwright'
import { env } from '../config/env.config.js'
import { logger } from '../utils/logger.js'

// Tiempo mínimo de espera entre acciones (ms) — scraping ético
const POLITE_DELAY_MS = 2000

/**
 * Espera cortés para no saturar el servidor
 * @param {number} ms - milisegundos a esperar
 */
function delay(ms = POLITE_DELAY_MS) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/**
 * Extrae datos financieros del portal configurado en TARGET_URL
 *
 * @param {string} symbol - Símbolo del activo (ej. "ECOPETROL", "BVC")
 * @returns {Promise<Array<{date: string, open: number, close: number,
 *           high: number, low: number, volume: number}>>}
 */
export async function extractFinancialData(symbol) {
  logger.info(`Iniciando extracción para: ${symbol}`)

  // 1. Lanzar navegador en modo headless
  const browser = await chromium.launch({ headless: true })
  const context = await browser.newContext({
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) ETL-Academico/1.0',
  })
  const page = await context.newPage()

  try {
    // 2. Navegar a la URL objetivo
    const url = env.TARGET_URL
    logger.info(`Navegando a: ${url}`)
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 })

    // 3. Espera cortés antes de interactuar
    await delay()
    logger.info('Página cargada. Esperando contenido…')

    // 4. Esperar a que el contenido dinámico esté listo
    // TODO: Ajustar el selector al portal financiero real
    //       Ejemplo para Yahoo Finance historical data:
    //       await page.waitForSelector('table[data-testid="historical-prices"]')
    await delay()

    // 5. Extraer datos de la tabla
    // TODO: Reemplazar con la lógica real de extracción
    //
    //   const rows = await page.$$eval('table tbody tr', (trs) =>
    //     trs.map((tr) => {
    //       const tds = tr.querySelectorAll('td')
    //       return {
    //         date:   tds[0]?.textContent.trim(),
    //         open:   parseFloat(tds[1]?.textContent.replace(/,/g, '')),
    //         high:   parseFloat(tds[2]?.textContent.replace(/,/g, '')),
    //         low:    parseFloat(tds[3]?.textContent.replace(/,/g, '')),
    //         close:  parseFloat(tds[4]?.textContent.replace(/,/g, '')),
    //         volume: parseInt(tds[6]?.textContent.replace(/,/g, ''), 10),
    //       }
    //     })
    //   )

    // Placeholder: retornar arreglo vacío hasta implementar la extracción real
    const rows = []

    logger.info(`Extracción finalizada. Filas obtenidas: ${rows.length}`)
    return rows
  } catch (err) {
    logger.error(`Error durante la extracción: ${err.message}`)
    return []
  } finally {
    // 6. Cerrar navegador (siempre)
    await browser.close()
    logger.info('Navegador cerrado correctamente.')
  }
}
