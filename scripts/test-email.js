/**
 * test-email.js
 * Envía un email de prueba con datos simulados para verificar la configuración SMTP.
 *
 * Uso:
 *   node scripts/test-email.js
 */
import { env } from '../src/config/env.config.js'
import { EmailService } from '../src/notifications/index.js'

// ── Crear servicio con la configuración del .env ───────────────────────────
const emailService = new EmailService({
  host:   env.MAIL_HOST,
  port:   env.MAIL_PORT,
  secure: env.MAIL_SECURE,
  user:   env.MAIL_USER,
  pass:   env.MAIL_PASS,
  from:   env.MAIL_FROM,
  to:     env.MAIL_TO,
})

// ── Datos simulados de un resumen ETL ──────────────────────────────────────
const resumenPrueba = {
  modo: 'fecha',
  fecha: '2026-03-20',
  duracionMs: 125400,
  fuentes: [
    { source: 'bvc-local',      extraidos: 31, insertados: 31, omitidos: 0 },
    { source: 'bvc-global',     extraidos: 22, insertados: 22, omitidos: 0 },
    { source: 'yahoo-finance',  extraidos: 6,  insertados: 6,  omitidos: 0 },
    { source: 'bvc-indices',    extraidos: 4,  insertados: 4,  omitidos: 0 },
  ],
  errores: [],
}

console.log('\n════════════════════════════════════════════════════')
console.log('  TEST — Envío de email de resumen ETL')
console.log('════════════════════════════════════════════════════')
console.log(`  SMTP: ${env.MAIL_HOST}:${env.MAIL_PORT}`)
console.log(`  De:   ${env.MAIL_FROM}`)
console.log(`  Para: ${env.MAIL_TO}`)
console.log(`  User: ${env.MAIL_USER ? '✅ configurado' : '❌ vacío'}`)
console.log(`  Pass: ${env.MAIL_PASS ? '✅ configurado' : '❌ vacío'}`)
console.log('════════════════════════════════════════════════════\n')

try {
  await emailService.enviarResumenETL(resumenPrueba)
  console.log('\n✅ Test completado — revisa tu bandeja de entrada\n')
} catch (err) {
  console.error('\n❌ Error:', err.message, '\n')
}
