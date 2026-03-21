/**
 * schema.js
 * Define y ejecuta la creación de la tabla principal
 * donde se almacenan los datos financieros extraídos.
 *
 * Columnas de auditoría:
 *   - source:      fuente de extracción ('bvc-local', 'bvc-global', 'yahoo-finance', 'bvc-indices')
 *   - inserted_at: timestamp real de cuándo se insertó el registro en la BD
 *
 * Ejecutar:  npm run db:init
 */
import { pool } from './connection.js'

const DROP_TABLE = `DROP TABLE IF EXISTS stock_data`

const CREATE_TABLE = `
  CREATE TABLE IF NOT EXISTS stock_data (
    id          SERIAL       PRIMARY KEY,
    symbol      VARCHAR(20)  NOT NULL,
    date        DATE         NOT NULL,
    source      VARCHAR(30)  NOT NULL,
    open        NUMERIC(12,4),
    close       NUMERIC(12,4),
    high        NUMERIC(12,4),
    low         NUMERIC(12,4),
    volume      NUMERIC(20,2),
    inserted_at TIMESTAMPTZ  DEFAULT NOW(),

    UNIQUE (symbol, date, source)
  )
`

// Índice para consultas frecuentes por fuente
const CREATE_INDEX_SOURCE = `
  CREATE INDEX IF NOT EXISTS idx_stock_data_source
  ON stock_data (source)
`

async function initSchema() {
  try {
    await pool.query(DROP_TABLE)
    console.log('[Schema] Tabla anterior eliminada.')

    await pool.query(CREATE_TABLE)
    console.log('[Schema] Tabla "stock_data" creada (source + inserted_at).')

    await pool.query(CREATE_INDEX_SOURCE)
    console.log('[Schema] Índice por source creado.')
  } catch (err) {
    console.error('[Schema] Error al crear la tabla:', err.message)
  } finally {
    await pool.end()
  }
}

// Si se ejecuta directamente: node src/db/schema.js
initSchema()
