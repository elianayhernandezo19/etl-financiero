/**
 * replay-failed-inserts.js
 * ──────────────────────────────────────────────────────────────────────────────
 * Lee el archivo logs/failed-inserts.ndjson (generado automáticamente cuando
 * un INSERT falla en stock-repository.js) y reintenta insertar cada registro
 * fallido en la base de datos.
 *
 * Este script permite recuperar datos perdidos sin volver a hacer scraping.
 *
 * Uso:
 *   npm run db:replay-failed
 *   node scripts/replay-failed-inserts.js
 *
 * El archivo NDJSON tiene una línea JSON por registro fallido:
 *   {"ts":"...","source":"bvc-local","symbol":"PFAVAL","date":"2022-05-06",
 *    "open":1885,"close":1885,"high":1885,"low":1885,"volume":2560191213.2,
 *    "error":"invalid input syntax for type bigint..."}
 *
 * Después de un replay exitoso, el archivo se archiva como
 *   logs/failed-inserts.YYYY-MM-DDTHH-MM-SS.done.ndjson
 * para mantener auditoría sin borrar el historial.
 */
import { readFileSync, writeFileSync, renameSync, existsSync, mkdirSync } from 'fs'
import { pool } from '../src/db/connection.js'

const FAILED_LOG  = 'logs/failed-inserts.ndjson'

const INSERT_QUERY = `
  INSERT INTO stock_data (symbol, date, source, open, close, high, low, volume)
  VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
  ON CONFLICT (symbol, date, source) DO NOTHING
`

async function replay() {
  console.log('╔══════════════════════════════════════════════════════════╗')
  console.log('║  Replay de inserts fallidos — logs/failed-inserts.ndjson ║')
  console.log('╚══════════════════════════════════════════════════════════╝\n')

  if (!existsSync(FAILED_LOG)) {
    console.log('✓ No existe logs/failed-inserts.ndjson — nada que reintentar.\n')
    await pool.end()
    return
  }

  const contenido = readFileSync(FAILED_LOG, 'utf8').trim()
  if (!contenido) {
    console.log('✓ El archivo de fallos está vacío — nada que reintentar.\n')
    await pool.end()
    return
  }

  const lineas = contenido.split('\n').filter(l => l.trim())
  console.log(`  Registros fallidos encontrados: ${lineas.length}\n`)

  let reinsertados = 0
  let duplicados   = 0
  let errores      = 0
  const aun_fallidos = []

  for (const linea of lineas) {
    let r
    try {
      r = JSON.parse(linea)
    } catch {
      console.warn(`  ⚠ Línea JSON inválida, se omite: ${linea.slice(0, 80)}`)
      continue
    }

    try {
      const result = await pool.query(INSERT_QUERY, [
        r.symbol,
        r.date,
        r.source,
        r.open,
        r.close,
        r.high,
        r.low,
        r.volume,
      ])

      if (result.rowCount > 0) {
        reinsertados++
        console.log(`  ✓ ${r.symbol.padEnd(12)} ${r.date}  [${r.source}]  vol=${r.volume}`)
      } else {
        duplicados++
        console.log(`  · ${r.symbol.padEnd(12)} ${r.date}  ya existía (ON CONFLICT)`)
      }
    } catch (err) {
      errores++
      aun_fallidos.push({ ...r, error: err.message, ts: new Date().toISOString() })
      console.error(`  ✗ ${r.symbol.padEnd(12)} ${r.date}  ERROR: ${err.message}`)
    }
  }

  console.log('\n──────────────────────────────────────────────────────────')
  console.log(`  Reinsertados : ${reinsertados}`)
  console.log(`  Duplicados   : ${duplicados}  (ON CONFLICT — ya estaban)`)
  console.log(`  Aún fallan   : ${errores}`)
  console.log('──────────────────────────────────────────────────────────\n')

  if (aun_fallidos.length > 0) {
    // Reescribir solo los que siguen fallando
    writeFileSync(FAILED_LOG, aun_fallidos.map(r => JSON.stringify(r)).join('\n') + '\n', 'utf8')
    console.log(`  ⚠ ${aun_fallidos.length} registros siguen fallando — quedan en ${FAILED_LOG}`)
    console.log('  Ejecuta la migración de columna y vuelve a correr este script.\n')
  } else {
    // Archivar el archivo original (no borrar — mantiene auditoría)
    const slug = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
    const archivo = `logs/failed-inserts.${slug}.done.ndjson`
    renameSync(FAILED_LOG, archivo)
    console.log(`  ✓ Todos los fallos resueltos.`)
    console.log(`  ✓ Archivo archivado como: ${archivo}\n`)
  }

  await pool.end()
}

replay()
