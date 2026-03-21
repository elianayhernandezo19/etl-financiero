/**
 * env.config.js
 * Centraliza la lectura de variables de entorno (.env)
 */
import dotenv from 'dotenv'
dotenv.config()

export const env = {
  // PostgreSQL
  DB_HOST:     process.env.DB_HOST     || 'localhost',
  DB_PORT:     process.env.DB_PORT     || 5432,
  DB_NAME:     process.env.DB_NAME     || 'bolsa_db',
  DB_USER:     process.env.DB_USER     || 'postgres',
  DB_PASSWORD: process.env.DB_PASSWORD || '',

  // Cron — por defecto: lunes a viernes a las 16:05 (hora Colombia)
  CRON_SCHEDULE: process.env.CRON_SCHEDULE || '5 16 * * 1-5',

  // URL objetivo de scraping
  TARGET_URL: process.env.TARGET_URL || 'https://finance.yahoo.com/quote/BVC/',

  // Modo headless: false = abre el navegador (desarrollo), true = silencioso (producción)
  // En .env coloca HEADLESS=false para ver el navegador mientras desarrollas
  HEADLESS: process.env.HEADLESS !== 'false',
}