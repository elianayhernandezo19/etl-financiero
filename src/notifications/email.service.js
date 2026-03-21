/**
 * email.service.js
 * Clase EmailService — envía resúmenes de ejecución ETL por correo electrónico.
 *
 * Responsabilidad única: construir y enviar el email de resumen.
 * Si no hay configuración SMTP (MAIL_USER vacío), actúa como stub que solo loguea.
 * Si el envío falla, loguea WARN pero NO interrumpe el pipeline.
 *
 * Dependencia: nodemailer (Gmail SMTP con App Password).
 */
import nodemailer from 'nodemailer'
import { logger } from '../utils/logger.js'

export class EmailService {

  /**
   * @param {object} config — configuración SMTP
   * @param {string} config.host
   * @param {number} config.port
   * @param {boolean} config.secure
   * @param {string} config.user
   * @param {string} config.pass
   * @param {string} config.from
   * @param {string} config.to
   */
  constructor(config) {
    this.config = config
    this.habilitado = !!(config.user && config.pass && config.to)

    if (this.habilitado) {
      this.transporter = nodemailer.createTransport({
        host: config.host,
        port: config.port,
        secure: config.secure,
        auth: {
          user: config.user,
          pass: config.pass,
        },
      })
      logger.info('[Email] Servicio de notificaciones configurado')
    } else {
      this.transporter = null
      logger.warn('[Email] Sin config SMTP — notificaciones deshabilitadas (solo log)')
    }
  }

  /**
   * Envía el resumen de ejecución ETL por email.
   * @param {object} resumen
   * @param {string} resumen.modo — 'fecha' | 'rango' | 'backfill' | 'diario'
   * @param {string} resumen.fecha — fecha o rango procesado
   * @param {number} resumen.duracionMs — duración total en milisegundos
   * @param {Array<{source, extraidos, insertados, omitidos}>} resumen.fuentes — resultados por fuente
   * @param {Array<{source, mensaje}>} resumen.errores — errores encontrados
   */
  async enviarResumenETL(resumen) {
    // Si no hay config, solo loguear el resumen
    if (!this.habilitado) {
      this._logResumen(resumen)
      return
    }

    try {
      const html = this._construirHTML(resumen)
      const texto = this._construirTextoPlano(resumen)
      const asunto = this._construirAsunto(resumen)

      await this.transporter.sendMail({
        from: this.config.from,
        to: this.config.to,
        subject: asunto,
        text: texto,
        html: html,
      })

      logger.info(`[Email] Resumen ETL enviado a ${this.config.to}`)
    } catch (err) {
      logger.warn(`[Email] Error enviando resumen: ${err.message} — el pipeline NO se interrumpe`)
    }
  }

  // ── Construcción del asunto ──────────────────────────────────────────────

  _construirAsunto(resumen) {
    const totalInsertados = resumen.fuentes.reduce((s, f) => s + f.insertados, 0)
    const hayErrores = resumen.errores.length > 0
    const estado = hayErrores ? '⚠️' : '✅'
    const modoLabel = {
      diario:   'Ejecución Diaria',
      fecha:    'Fecha Única',
      rango:    'Rango de Fechas',
      backfill: 'Backfill Histórico',
    }[resumen.modo] ?? resumen.modo
    return `${estado} ETL Financiero — ${modoLabel} — ${totalInsertados} registros — ${resumen.fecha}`
  }

  // ── Construcción del HTML ────────────────────────────────────────────────

  _construirHTML(resumen) {
    const totalExtraidos = resumen.fuentes.reduce((s, f) => s + f.extraidos, 0)
    const totalInsertados = resumen.fuentes.reduce((s, f) => s + f.insertados, 0)
    const totalOmitidos = resumen.fuentes.reduce((s, f) => s + f.omitidos, 0)
    const duracion = this._formatearDuracion(resumen.duracionMs)

    const filasTabla = resumen.fuentes.map(f => `
      <tr>
        <td style="padding:8px;border:1px solid #ddd">${f.source}</td>
        <td style="padding:8px;border:1px solid #ddd;text-align:right">${f.extraidos}</td>
        <td style="padding:8px;border:1px solid #ddd;text-align:right;color:#27ae60"><b>${f.insertados}</b></td>
        <td style="padding:8px;border:1px solid #ddd;text-align:right;color:#95a5a6">${f.omitidos}</td>
      </tr>
    `).join('')

    const filaTotales = `
      <tr style="background:#f8f9fa;font-weight:bold">
        <td style="padding:8px;border:1px solid #ddd">TOTAL</td>
        <td style="padding:8px;border:1px solid #ddd;text-align:right">${totalExtraidos}</td>
        <td style="padding:8px;border:1px solid #ddd;text-align:right;color:#27ae60">${totalInsertados}</td>
        <td style="padding:8px;border:1px solid #ddd;text-align:right;color:#95a5a6">${totalOmitidos}</td>
      </tr>
    `

    const seccionErrores = resumen.errores.length > 0 ? `
      <h3 style="color:#e74c3c">⚠️ Errores (${resumen.errores.length})</h3>
      <ul>
        ${resumen.errores.map(e => `<li><b>[${e.source}]</b> ${e.mensaje}</li>`).join('')}
      </ul>
    ` : ''

    return `
    <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto">
      <h2 style="color:#2c3e50;border-bottom:2px solid #3498db;padding-bottom:10px">
        📊 ETL Financiero — Resumen de ejecución
      </h2>

      <table style="width:100%;margin:15px 0">
        <tr><td style="color:#7f8c8d">Modo:</td><td><b>${resumen.modo}</b></td></tr>
        <tr><td style="color:#7f8c8d">Fecha/Rango:</td><td><b>${resumen.fecha}</b></td></tr>
        <tr><td style="color:#7f8c8d">Ejecutado:</td><td>${new Date().toLocaleString('es-CO', { timeZone: 'America/Bogota' })}</td></tr>
        <tr><td style="color:#7f8c8d">Duración:</td><td>${duracion}</td></tr>
      </table>

      <h3 style="color:#2c3e50">Resultados por fuente</h3>
      <table style="width:100%;border-collapse:collapse">
        <thead>
          <tr style="background:#3498db;color:white">
            <th style="padding:8px;text-align:left">Fuente</th>
            <th style="padding:8px;text-align:right">Extraídos</th>
            <th style="padding:8px;text-align:right">Insertados</th>
            <th style="padding:8px;text-align:right">Omitidos</th>
          </tr>
        </thead>
        <tbody>
          ${filasTabla}
          ${filaTotales}
        </tbody>
      </table>

      ${seccionErrores}

      <hr style="border:0;border-top:1px solid #eee;margin:20px 0">
      <p style="color:#95a5a6;font-size:12px">
        ETL Financiero — Sistema académico · Universidad del Quindío · Análisis de Algoritmos
      </p>
    </div>
    `
  }

  // ── Construcción del texto plano (fallback) ──────────────────────────────

  _construirTextoPlano(resumen) {
    const totalInsertados = resumen.fuentes.reduce((s, f) => s + f.insertados, 0)
    const totalOmitidos = resumen.fuentes.reduce((s, f) => s + f.omitidos, 0)
    const duracion = this._formatearDuracion(resumen.duracionMs)

    let texto = `ETL Financiero — Resumen de ejecución\n`
    texto += `${'═'.repeat(45)}\n`
    texto += `Modo: ${resumen.modo}\n`
    texto += `Fecha/Rango: ${resumen.fecha}\n`
    texto += `Ejecutado: ${new Date().toISOString()}\n`
    texto += `Duración: ${duracion}\n\n`

    texto += `Resultados por fuente:\n`
    texto += `${'─'.repeat(45)}\n`
    for (const f of resumen.fuentes) {
      texto += `  ${f.source}: ${f.insertados} insertados, ${f.omitidos} omitidos (${f.extraidos} extraídos)\n`
    }
    texto += `${'─'.repeat(45)}\n`
    texto += `  TOTAL: ${totalInsertados} insertados, ${totalOmitidos} omitidos\n\n`

    if (resumen.errores.length > 0) {
      texto += `Errores (${resumen.errores.length}):\n`
      for (const e of resumen.errores) {
        texto += `  [${e.source}] ${e.mensaje}\n`
      }
    }

    texto += `\nETL Financiero — Sistema académico UQ\n`
    return texto
  }

  // ── Log del resumen (cuando no hay SMTP) ─────────────────────────────────

  _logResumen(resumen) {
    const totalInsertados = resumen.fuentes.reduce((s, f) => s + f.insertados, 0)
    const totalOmitidos = resumen.fuentes.reduce((s, f) => s + f.omitidos, 0)
    const duracion = this._formatearDuracion(resumen.duracionMs)

    logger.info(`[Email][Stub] ════ Resumen ETL (${resumen.modo}) ════`)
    logger.info(`[Email][Stub] Fecha: ${resumen.fecha} | Duración: ${duracion}`)
    for (const f of resumen.fuentes) {
      logger.info(`[Email][Stub]   ${f.source}: ${f.insertados} insertados, ${f.omitidos} omitidos`)
    }
    logger.info(`[Email][Stub] Total: ${totalInsertados} insertados, ${totalOmitidos} omitidos`)
    if (resumen.errores.length > 0) {
      logger.warn(`[Email][Stub] ${resumen.errores.length} errores encontrados`)
    }
  }

  // ── Utilidades ───────────────────────────────────────────────────────────

  _formatearDuracion(ms) {
    if (ms < 1000) return `${ms}ms`
    const seg = Math.floor(ms / 1000)
    const min = Math.floor(seg / 60)
    const segRestantes = seg % 60
    if (min === 0) return `${seg}s`
    return `${min}m ${segRestantes}s`
  }
}
