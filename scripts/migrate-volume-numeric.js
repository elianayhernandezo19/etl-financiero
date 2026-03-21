/**
 * migrate-volume-numeric.js
 * ──────────────────────────────────────────────────────────────────────────────
 * Migración segura: cambia el tipo de la columna `volume` de BIGINT a
 * NUMERIC(20,2) SIN perder ningún dato existente.
 *
 * Razón: BVC reporta el volumen monetario en COP con decimales
 * (ej. "2560191213.2") — BIGINT rechaza valores con punto decimal.
 * NUMERIC(20,2) acepta hasta 18 dígitos enteros + 2 decimales.
 *
 * ⚠ No usar `npm run db:init` para este cambio — ese comando
 *   hace DROP TABLE y borra todos los datos cargados.
 *
 * Uso:
 *   npm run db:migrate-volume
 *   node scripts/migrate-volume-numeric.js
 */
import { pool } from '../src/db/connection.js'

async function migrar() {
  console.log('╔══════════════════════════════════════════════════════════╗')
  console.log('║  Migración: volume BIGINT → NUMERIC(20,2)                ║')
  console.log('╚══════════════════════════════════════════════════════════╝\n')

  const client = await pool.connect()

  try {
    // 1. Ver el tipo actual de la columna
    const { rows: antes } = await client.query(`
      SELECT data_type, numeric_precision, numeric_scale
      FROM information_schema.columns
      WHERE table_name = 'stock_data' AND column_name = 'volume'
    `)

    if (antes.length === 0) {
      console.error('✗ Tabla stock_data o columna volume no encontrada.')
      process.exit(1)
    }

    const tipoActual = antes[0].data_type
    console.log(`  Tipo actual de volume: ${tipoActual}`)

    if (tipoActual === 'numeric') {
      console.log('\n✓ La columna ya es NUMERIC — no se necesita migración.')
      return
    }

    // 2. Contar registros antes
    const { rows: [{ total }] } = await client.query('SELECT COUNT(*)::int AS total FROM stock_data')
    console.log(`  Registros en la tabla antes de migrar: ${total.toLocaleString('es-CO')}`)

    // 3. Ejecutar la migración dentro de una transacción
    console.log('\n  Ejecutando ALTER TABLE...')
    await client.query('BEGIN')
    await client.query(`
      ALTER TABLE stock_data
        ALTER COLUMN volume TYPE NUMERIC(20,2)
        USING volume::NUMERIC(20,2)
    `)
    await client.query('COMMIT')

    // 4. Verificar el nuevo tipo
    const { rows: despues } = await client.query(`
      SELECT data_type, numeric_precision, numeric_scale
      FROM information_schema.columns
      WHERE table_name = 'stock_data' AND column_name = 'volume'
    `)
    const tipNuevo = `${despues[0].data_type}(${despues[0].numeric_precision},${despues[0].numeric_scale})`
    console.log(`\n✓ Migración exitosa — volume ahora es: ${tipNuevo}`)
    console.log(`✓ Registros conservados: ${total.toLocaleString('es-CO')}`)
    console.log('\n  Próximo paso: node scripts/replay-failed-inserts.js')
    console.log('  para reinsertar los registros que fallaron antes.\n')

  } catch (err) {
    await client.query('ROLLBACK').catch(() => {})
    console.error(`\n✗ Error durante la migración: ${err.message}`)
    console.error('  La transacción fue revertida — ningún dato se modificó.')
    process.exit(1)
  } finally {
    client.release()
    await pool.end()
  }
}

migrar()
