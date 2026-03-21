/**
 * test-yahoo-etf.js
 * ──────────────────────────────────────────────────────────────────────────────
 * Script de prueba para extraer histórico de ETFs desde Yahoo Finance.
 * Muestra en consola:
 *   - Resumen por ETF (total de registros y rango de fechas)
 *   - Últimas 5 filas de cada ETF (datos más recientes)
 *   - Vista del esquema stock_data completo de un ETF a elección
 *
 * USO
 * ───
 *   node scripts/test-yahoo-etf.js           → todos los ETFs, 5 años
 *   node scripts/test-yahoo-etf.js VOO        → solo VOO, 5 años
 *   node scripts/test-yahoo-etf.js VOO 2024-01-01  → VOO desde 2024
 *
 * No requiere navegador — usa fetch nativo.
 * No inserta en base de datos.
 */

import { YahooEtfScraper, PORTAFOLIO_ETFS } from '../src/scrapers/yahoo-etf.scraper.js'

const [simboloArg, desdeArg] = process.argv.slice(2)
const SIMBOLOS = simboloArg ? [simboloArg.toUpperCase()] : PORTAFOLIO_ETFS
const DESDE    = desdeArg  ?? YahooEtfScraper.DESDE
const HASTA    = new Date().toISOString().split('T')[0]

async function main() {
  console.log('\n' + '═'.repeat(70))
  console.log('  ETL Financiero — Prueba Yahoo Finance ETFs')
  console.log('═'.repeat(70))
  console.log(`  Símbolos:   ${SIMBOLOS.join(', ')}`)
  console.log(`  Período:    ${DESDE} → ${HASTA}`)
  console.log(`  Fuente:     Yahoo Finance API v8 (fetch nativo, sin navegador)`)
  console.log('─'.repeat(70) + '\n')

  const scraper = new YahooEtfScraper()
  const resumen = []
  const errores = []

  for (const symbol of SIMBOLOS) {
    console.log(`\n${'─'.repeat(70)}`)
    console.log(`  ${symbol}`)
    console.log('─'.repeat(70))

    const { raw, formatted } = await scraper.extraerSimbolo(symbol, DESDE, HASTA)

    if (formatted.length === 0) {
      console.log(`  ⚠  Sin datos para ${symbol}`)
      errores.push(symbol)
      continue
    }

    const primero = formatted[0]
    const ultimo  = formatted[formatted.length - 1]

    resumen.push({
      symbol,
      registros: formatted.length,
      desde:     primero.date,
      hasta:     ultimo.date,
      'close actual': ultimo.close,
      'close 2021-01': primero.close,
    })

    // Últimas 5 filas — los datos más recientes
    const ultimos5 = formatted.slice(-5)
    console.log(`  Últimos 5 registros (más recientes):`)
    console.table(ultimos5)

    // Pausa entre símbolos
    if (SIMBOLOS.indexOf(symbol) < SIMBOLOS.length - 1) {
      await scraper.wait(2500)
    }
  }

  // ══════════════════════════════════════════════════════════════════════════
  // RESUMEN FINAL
  // ══════════════════════════════════════════════════════════════════════════
  console.log('\n' + '═'.repeat(70))
  console.log('  RESUMEN — Histórico extraído por ETF')
  console.log('═'.repeat(70))

  if (resumen.length > 0) console.table(resumen)

  if (errores.length > 0) {
    console.log(`\n  ⚠  ETFs sin datos: ${errores.join(', ')}`)
    console.log('     Posibles causas:')
    console.log('     1. Yahoo Finance bloqueó la solicitud (HTTP 401/403)')
    console.log('     2. Problema de conectividad')
    console.log('     3. El símbolo no es válido para esta API')
  }

  console.log('\n' + '═'.repeat(70))
  console.log('  VERIFICACIÓN — Muestra stock_data (últimas 10 filas del primer ETF)')
  console.log('═'.repeat(70))

  if (resumen.length > 0) {
    const primerSimbolo = SIMBOLOS[0]
    const { formatted } = await scraper.extraerSimbolo(primerSimbolo, DESDE, HASTA)
    const muestra = formatted.slice(-10)
    console.log(`\n  ${primerSimbolo} — ${muestra.length} registros mostrados de ${formatted.length} totales\n`)
    console.table(muestra)
  }

  console.log('\n' + '─'.repeat(70))
  console.log('  ✓ Prueba completada. Sin inserción en base de datos.\n')
}

main().catch((err) => {
  console.error('\n✗ Error inesperado:', err.message)
  process.exit(1)
})
