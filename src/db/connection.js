/**
 * connection.js
 * Crea y exporta un Pool de conexiones a PostgreSQL
 */
import pg from 'pg'
import { env } from '../config/env.config.js'

const { Pool } = pg

const pool = new Pool({
  host:     env.DB_HOST,
  port:     env.DB_PORT,
  database: env.DB_NAME,
  user:     env.DB_USER,
  password: env.DB_PASSWORD,
})

pool.on('connect', () => {
  console.log('[DB] Nueva conexión establecida con PostgreSQL')
})

pool.on('error', (err) => {
  console.error('[DB] Error inesperado en el pool:', err.message)
})

export { pool }
