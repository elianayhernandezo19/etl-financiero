/**
 * test-bvc-acciones.js
 * ──────────────────────────────────────────────────────────────────────────────
 * Script de prueba para extraer acciones de Renta Variable (BVC).
 * Muestra DOS tablas en consola:
 *   1. Datos CRUDOS — tal como salen de la tabla BVC
 *   2. Datos FORMATEADOS — en el esquema stock_data (symbol, date, open, high, low, close, volume)
 *
 * USO
 * ───
 *   node scripts/test-bvc-acciones.js                  → fecha por defecto: 2026/03/19
 *   node scripts/test-bvc-acciones.js 2026/03/18       → fecha específica
 *
 * HEADLESS
 * ────────
 *   HEADLESS=false  → abre Chrome visible (desarrollo)
 *   HEADLESS=true   → sin ventana (producción)
 */

import { BvcAccionesScraper, PORTAFOLIO_BVC } from '../src/scrapers/bvc-acciones.scraper.js'
import { env } from '../src/config/env.config.js'

const FECHA = process.argv[2] ?? '2026/03/19'

async function main() {
  console.log('\n' + '═'.repeat(70))
  console.log('  ETL Financiero — Prueba BVC Renta Variable (Acciones OHLCV)')
  console.log('═'.repeat(70))
  console.log(`  Fecha:      ${FECHA}`)
  console.log(`  Navegador:  ${env.HEADLESS ? 'headless' : 'visual'}`)
  console.log(`  Portafolio: ${PORTAFOLIO_BVC.join(', ')}`)
  console.log(`  Fuente:     https://www.bvc.com.co/mercado-local-en-linea?tab=renta_variable`)
  console.log('─'.repeat(70) + '\n')

  const scraper = new BvcAccionesScraper({
    headless: env.HEADLESS,
    debug:    !env.HEADLESS,
  })

  try {
    console.log('Iniciando scraper...\n')
    const { raw, formatted } = await scraper.extraerPorFecha(FECHA)

    if (raw.length === 0) {
      console.log('⚠  No se encontraron datos de acciones.')
      console.log('   Posibles causas:')
      console.log('   1. Día no hábil (fin de semana o festivo)')
      console.log('   2. La fecha no tiene datos en BVC')
      console.log('   3. Los selectores CSS cambiaron — revisa debug-bvc-rv-*.png\n')
      return
    }

    // ══════════════════════════════════════════════════════════════════════════
    // TABLA 1: Datos CRUDOS — tal como vienen de la tabla BVC
    // ══════════════════════════════════════════════════════════════════════════
    console.log('┌' + '─'.repeat(68) + '┐')
    console.log('│  TABLA 1: Datos CRUDOS extraídos de BVC' + ' '.repeat(27) + '│')
    console.log('│  (tal como salen de la página, sin transformar)' + ' '.repeat(19) + '│')
    console.log('└' + '─'.repeat(68) + '┘')
    console.log(`  Total acciones en tabla: ${raw.length}\n`)
    console.table(raw)

    // ══════════════════════════════════════════════════════════════════════════
    // TABLA 2: Datos FORMATEADOS al esquema stock_data
    // ══════════════════════════════════════════════════════════════════════════
    console.log('\n┌' + '─'.repeat(68) + '┐')
    console.log('│  TABLA 2: Datos FORMATEADOS → esquema stock_data' + ' '.repeat(18) + '│')
    console.log('│  (listos para INSERT en PostgreSQL)' + ' '.repeat(32) + '│')
    console.log('└' + '─'.repeat(68) + '┘')
    console.log(`  Total registros válidos: ${formatted.length}\n`)
    console.table(formatted)

    // ══════════════════════════════════════════════════════════════════════════
    // TABLA 3: Solo acciones del portafolio (12 acciones colombianas)
    // ══════════════════════════════════════════════════════════════════════════
    const portafolio = BvcAccionesScraper.filtrarPortafolio(formatted)
    console.log('\n┌' + '─'.repeat(68) + '┐')
    console.log('│  TABLA 3: Solo acciones del PORTAFOLIO (12 activos BVC)' + ' '.repeat(12) + '│')
    console.log('│  Filtrado con PORTAFOLIO_BVC' + ' '.repeat(39) + '│')
    console.log('└' + '─'.repeat(68) + '┘')
    console.log(`  Encontradas: ${portafolio.length} de ${PORTAFOLIO_BVC.length} del portafolio\n`)

    if (portafolio.length > 0) {
      console.table(portafolio)
    } else {
      console.log('  ⚠ Ninguna acción del portafolio encontrada en la tabla.')
      console.log('  Acciones disponibles en la tabla:')
      formatted.forEach((r) => console.log(`    - ${r.symbol}`))
    }

    // Resumen final
    console.log('\n' + '═'.repeat(70))
    console.log('  RESUMEN')
    console.log('═'.repeat(70))
    console.log(`  Fecha:               ${FECHA}`)
    console.log(`  Acciones en tabla:   ${raw.length}`)
    console.log(`  Registros válidos:   ${formatted.length}`)
    console.log(`  Del portafolio:      ${portafolio.length}/${PORTAFOLIO_BVC.length}`)

    // Mostrar cuáles faltan
    if (portafolio.length < PORTAFOLIO_BVC.length) {
      const encontrados = new Set(portafolio.map((r) => r.symbol))
      const faltantes = PORTAFOLIO_BVC.filter((s) => !encontrados.has(s))
      console.log(`  Faltantes:           ${faltantes.join(', ')}`)
    }

    console.log('─'.repeat(70))
    console.log('  ✓ Prueba completada. Sin inserción en base de datos.\n')
  } catch (error) {
    console.error('\n✗ Error durante la extracción:')
    console.error(`  ${error.message}\n`)
    if (!env.HEADLESS) console.error(error.stack)
    process.exit(1)
  }
}

main()
