/**
 * schema.js
 * Define y ejecuta la creación de la tabla principal
 * donde se almacenan los datos financieros extraídos.
 *
 * Ejecutar una vez:  npm run db:init
 */
import { pool } from './connection.js'

const CREATE_TABLE = `
  CREATE TABLE IF NOT EXISTS stock_data (
    id         SERIAL       PRIMARY KEY,
    symbol     VARCHAR(20)  NOT NULL,
    date       DATE         NOT NULL,
    open       NUMERIC(12,4),
    close      NUMERIC(12,4),
    high       NUMERIC(12,4),
    low        NUMERIC(12,4),
    volume     BIGINT,
    created_at TIMESTAMPTZ  DEFAULT NOW(),

    UNIQUE (symbol, date)
  )
`

async function initSchema() {
  try {
    await pool.query(CREATE_TABLE)
    console.log('[Schema] Tabla "stock_data" lista.')
  } catch (err) {
    console.error('[Schema] Error al crear la tabla:', err.message)
  } finally {
    await pool.end()
  }
}

// Si se ejecuta directamente: node src/db/schema.js
initSchema()
