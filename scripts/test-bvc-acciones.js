x/**
 * test-bvc-acciones.js
 * ──────────────────────────────────────────────────────────────────────────────
 * Script de prueba para extraer acciones de BVC Renta Variable.
 * Extrae DOS mercados en el mismo ciclo de navegador:
 *   1. Mercado Local (Contado) — OHLCV completo
 *   2. Mercado Global Colombiano (MGC) — solo Close + Volume
 *
 * USO
 * ───
 *   node scripts/test-bvc-acciones.js                  → fecha por defecto: 2026/03/19
 *   node scripts/test-bvc-acciones.js 2026/03/20       → fecha específica
 *
 * HEADLESS
 * ────────
 *   HEADLESS=false  → abre Chrome visible (desarrollo)
 *   HEADLESS=true   → sin ventana (producción)
 */

import { BvcAccionesScraper, PORTAFOLIO_BVC } from '../src/scrapers/bvc-acciones.scraper.js'
import { env } from '../src/config/env.config.js'

const FECHA = process.argv[2] ?? '2026/03/19'

function printHeader(titulo, subtitulo) {
  console.log('\n┌' + '─'.repeat(68) + '┐')
  console.log('│  ' + titulo.padEnd(66) + '│')
  if (subtitulo) console.log('│  ' + subtitulo.padEnd(66) + '│')
  console.log('└' + '─'.repeat(68) + '┘')
}

async function main() {
  console.log('\n' + '═'.repeat(70))
  console.log('  ETL Financiero — Prueba BVC Renta Variable')
  console.log('  Mercado Local + Mercado Global Colombiano')
  console.log('═'.repeat(70))
  console.log(`  Fecha:      ${FECHA}`)
  console.log(`  Navegador:  ${env.HEADLESS ? 'headless' : 'visual'}`)
  console.log(`  Portafolio: ${PORTAFOLIO_BVC.join(', ')}`)
  console.log('─'.repeat(70) + '\n')

  const scraper = new BvcAccionesScraper({
    headless: env.HEADLESS,
    debug:    !env.HEADLESS,
  })

  try {
    console.log('Iniciando scraper...\n')
    const { local, global } = await scraper.extraerPorFecha(FECHA)

    // ══════════════════════════════════════════════════════════════════════
    // MERCADO LOCAL
    // ══════════════════════════════════════════════════════════════════════
    console.log('\n' + '═'.repeat(70))
    console.log('  MERCADO LOCAL (Contado) — OHLCV')
    console.log('═'.repeat(70))

    if (local.raw.length === 0) {
      console.log('  ⚠  Sin datos de mercado local para esta fecha.\n')
    } else {
      printHeader(
        `TABLA 1: Datos CRUDOS — Mercado Local`,
        `(tal como salen de la página, sin transformar)`
      )
      console.log(`  Total acciones: ${local.raw.length}\n`)
      console.table(local.raw)

      printHeader(
        `TABLA 2: Datos FORMATEADOS → esquema stock_data`,
        `(listos para INSERT en PostgreSQL)`
      )
      console.log(`  Total registros válidos: ${local.formatted.length}\n`)
      console.table(local.formatted)

      // Portafolio local
      const portLocal = BvcAccionesScraper.filtrarPortafolio(local.formatted)
      printHeader(
        `TABLA 3: Solo acciones del PORTAFOLIO (12 activos BVC)`,
        `Filtrado con PORTAFOLIO_BVC`
      )
      console.log(`  Encontradas: ${portLocal.length} de ${PORTAFOLIO_BVC.length} del portafolio\n`)
      if (portLocal.length > 0) console.table(portLocal)
    }

    // ══════════════════════════════════════════════════════════════════════
    // MERCADO GLOBAL COLOMBIANO
    // ══════════════════════════════════════════════════════════════════════
    console.log('\n' + '═'.repeat(70))
    console.log('  MERCADO GLOBAL COLOMBIANO (MGC) — Solo Close + Volume')
    console.log('═'.repeat(70))

    if (global.raw.length === 0) {
      console.log('  ⚠  Sin datos de mercado global para esta fecha.\n')
    } else {
      printHeader(
        `TABLA 4: Datos CRUDOS — Mercado Global`,
        `(close, volume + emisor/nombre del activo)`
      )
      console.log(`  Total activos: ${global.raw.length}\n`)
      console.table(global.raw)

      printHeader(
        `TABLA 5: Datos FORMATEADOS → esquema stock_data`,
        `(open=high=low=close porque MGC no tiene OHLV)`
      )
      console.log(`  Total registros válidos: ${global.formatted.length}\n`)
      console.table(global.formatted)
    }

    // ══════════════════════════════════════════════════════════════════════
    // RESUMEN
    // ══════════════════════════════════════════════════════════════════════
    const portLocal = BvcAccionesScraper.filtrarPortafolio(local.formatted)
    console.log('\n' + '═'.repeat(70))
    console.log('  RESUMEN')
    console.log('═'.repeat(70))
    console.log(`  Fecha:                    ${FECHA}`)
    console.log(`  ── Mercado Local ──`)
    console.log(`  Acciones en tabla:        ${local.raw.length}`)
    console.log(`  Registros válidos:        ${local.formatted.length}`)
    console.log(`  Del portafolio:           ${portLocal.length}/${PORTAFOLIO_BVC.length}`)

    if (portLocal.length < PORTAFOLIO_BVC.length) {
      const encontrados = new Set(portLocal.map((r) => r.symbol))
      const faltantes = PORTAFOLIO_BVC.filter((s) => !encontrados.has(s))
      console.log(`  Faltantes:                ${faltantes.join(', ')}`)
    }

    console.log(`  ── Mercado Global ──`)
    console.log(`  Activos en tabla:         ${global.raw.length}`)
    console.log(`  Registros válidos:        ${global.formatted.length}`)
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
