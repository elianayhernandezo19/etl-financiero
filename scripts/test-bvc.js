/**
 * test-bvc.js
 * ──────────────────────────────────────────────────────────────────────────────
 * Script de prueba para extraer índices accionarios de BVC.
 * No inserta datos en la base de datos — solo extrae y muestra en consola.
 *
 * USO
 * ───
 *   node scripts/test-bvc.js              → fecha por defecto: 2026/03/20
 *   node scripts/test-bvc.js 2026/03/19   → fecha específica como argumento
 *
 * O desde npm:
 *   npm run test:bvc
 *   npm run test:bvc -- 2026/03/19
 *
 * CONTROLAR EL NAVEGADOR (variable de entorno en .env)
 * ─────────────────────────────────────────────────────
 *   HEADLESS=false  → abre el navegador Chrome para ver qué hace el scraper
 *                     ideal durante desarrollo y depuración
 *
 *   HEADLESS=true   → sin ventana, modo silencioso
 *                     ideal en producción o CI/CD
 *
 * CÓMO ENTENDER LA EJECUCIÓN
 * ───────────────────────────
 * El flujo es:
 *   1. Node.js lanza Chromium (headless o visual según HEADLESS)
 *   2. Playwright navega a la URL de BVC
 *   3. Espera que Angular renderice la tabla (~5 seg)
 *   4. Selecciona la fecha en el dropdown
 *   5. Extrae las filas de la tabla
 *   6. Muestra los datos en consola con console.table()
 *   7. Cierra el navegador
 *
 * Si la extracción falla, revisa:
 *   - debug-bvc-1-inicial.png  → captura después de cargar la página
 *   - debug-bvc-2-tabla.png    → captura después de seleccionar la fecha
 */

import { BvcIndicesScraper } from '../src/scrapers/bvc-indices.scraper.js'
import { env } from '../src/config/env.config.js'

// Fecha a consultar: argumento de línea de comandos o valor por defecto
const FECHA = process.argv[2] ?? '2026/03/20'

async function main() {
  console.log('\n' + '═'.repeat(60))
  console.log('  ETL Financiero — Prueba BVC Índices Accionarios')
  console.log('═'.repeat(60))
  console.log(`  Fecha:     ${FECHA}`)
  console.log(`  Navegador: ${env.HEADLESS ? 'headless (sin ventana)' : 'visual (abierto en pantalla)'}`)
  console.log(`  Fuente:    https://www.bvc.com.co/mercado-local-en-linea?tab=indices_accionarios`)
  console.log('─'.repeat(60) + '\n')

  // Instanciar el scraper pasando la variable de entorno HEADLESS
  // headless: true  → Chrome corre invisible (para producción)
  // headless: false → Chrome abre una ventana visible (para depuración)
  const scraper = new BvcIndicesScraper({
    headless: env.HEADLESS,
    // debug activa logs más detallados en consola (útil con HEADLESS=false)
    debug: !env.HEADLESS,
  })

  try {
    console.log('Iniciando scraper...\n')
    const datos = await scraper.extraerPorFecha(FECHA)

    // ── Resultado ────────────────────────────────────────────────────────────
    if (datos.length === 0) {
      console.log('⚠  No se encontraron datos.\n')
      console.log('Posibles causas:')
      console.log('  1. La fecha no existe en el dropdown (día no hábil o fuera de rango)')
      console.log('  2. Los selectores CSS necesitan ajuste — revisa debug-bvc-*.png')
      console.log('  3. BVC cambió la estructura de su página\n')
      console.log('Consejo: corre con HEADLESS=false y abre DevTools (F12) para inspeccionar')
      return
    }

    console.log(`✓ ${datos.length} índices extraídos para ${FECHA}:\n`)

    // Mostrar como tabla formateada en consola
    console.table(datos)

    // Resumen compacto una línea por índice
    console.log('\nResumen:')
    datos.forEach((d) => {
      const signo    = d.variacionAbsoluta >= 0 ? '+' : ''
      const tendencia = d.variacionAbsoluta >= 0 ? '▲' : '▼'
      console.log(
        `  ${tendencia} ${d.indice.padEnd(22)}` +
        `  Hoy: ${String(d.valorHoy).padStart(10)}` +
        `  Var: ${signo}${d.variacionPorcentual}%`
      )
    })

    console.log('\n✓ Prueba completada. Sin inserción en base de datos.')
    console.log('  Para cargar en PostgreSQL, el siguiente paso es npm run db:init + ETL pipeline.\n')
  } catch (error) {
    console.error('\n✗ Error durante la extracción:')
    console.error(`  ${error.message}\n`)
    // Stack trace solo en desarrollo
    if (!env.HEADLESS) {
      console.error(error.stack)
    }
    process.exit(1)
  }
}

main()
