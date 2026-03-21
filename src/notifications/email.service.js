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
    const totalExtraidos  = resumen.fuentes.reduce((s, f) => s + f.extraidos, 0)
    const totalInsertados = resumen.fuentes.reduce((s, f) => s + f.insertados, 0)
    const totalOmitidos   = resumen.fuentes.reduce((s, f) => s + f.omitidos, 0)
    const duracion        = this._formatearDuracion(resumen.duracionMs)
    const hayErrores      = resumen.errores.length > 0
    const estadoColor     = hayErrores ? '#d97706' : '#059669'
    const estadoIcono     = hayErrores ? '⚠️' : '✅'
    const estadoTexto     = hayErrores ? 'CON ADVERTENCIAS' : 'COMPLETADO'
    const fechaHora       = new Date().toLocaleString('es-CO', { timeZone: 'America/Bogota' })

    const modoLabel = {
      diario:   'Ejecución Diaria',
      fecha:    'Fecha Única',
      rango:    'Rango de Fechas',
      backfill: 'Backfill Histórico',
    }[resumen.modo] ?? resumen.modo

    const sourceLabel = (s) => ({
      'bvc-local':    'BVC Mercado Local',
      'bvc-global':   'BVC Mercado Global (MGC)',
      'bvc-indices':  'BVC Índices Accionarios',
      'yahoo-finance':'Yahoo Finance ETFs',
    })[s] ?? s

    const filasFuentes = resumen.fuentes.map((f, i) => {
      const bg = i % 2 === 0 ? '#ffffff' : '#f8fafc'
      return `
        <tr style="background:${bg}">
          <td style="padding:11px 16px;border-bottom:1px solid #eef2f7;color:#374151;font-size:13px">${sourceLabel(f.source)}</td>
          <td style="padding:11px 16px;border-bottom:1px solid #eef2f7;text-align:right;color:#6b7280;font-size:13px">${f.extraidos}</td>
          <td style="padding:11px 16px;border-bottom:1px solid #eef2f7;text-align:right;color:#059669;font-weight:700;font-size:13px">${f.insertados}</td>
          <td style="padding:11px 16px;border-bottom:1px solid #eef2f7;text-align:right;color:#9ca3af;font-size:13px">${f.omitidos}</td>
        </tr>`
    }).join('')

    const filaTotales = `
      <tr style="background:#eef2fb">
        <td style="padding:12px 16px;font-weight:700;color:#1e2a5e;font-size:13px;border-top:2px solid #c7d2fe">TOTAL</td>
        <td style="padding:12px 16px;text-align:right;font-weight:700;color:#374151;font-size:13px;border-top:2px solid #c7d2fe">${totalExtraidos}</td>
        <td style="padding:12px 16px;text-align:right;font-weight:700;color:#059669;font-size:13px;border-top:2px solid #c7d2fe">${totalInsertados}</td>
        <td style="padding:12px 16px;text-align:right;font-weight:700;color:#9ca3af;font-size:13px;border-top:2px solid #c7d2fe">${totalOmitidos}</td>
      </tr>`

    const bloqueOmitidos = totalOmitidos > 0 ? `
      <div style="background:#fffbeb;border-left:4px solid #f59e0b;padding:11px 16px;margin-bottom:20px;font-size:12px;color:#78350f;border-radius:0 6px 6px 0">
        <b>¿Por qué hay registros "Ya en BD"?</b><br>
        El sistema es <b>idempotente</b>: si el ETL se ejecuta dos veces para la misma fecha,
        los registros ya existentes se detectan por
        <code style="background:#fef3c7;padding:1px 4px;border-radius:3px">(símbolo, fecha, fuente)</code>
        y <b>no se duplican</b>. No es un error — es el comportamiento esperado.
      </div>` : ''

    const bloqueErrores = hayErrores ? `
      <div style="background:#fef2f2;border:1px solid #fecaca;border-radius:8px;padding:16px;margin-top:20px">
        <div style="color:#dc2626;font-weight:700;font-size:13px;margin-bottom:10px">⚠️ Advertencias / Errores (${resumen.errores.length})</div>
        ${resumen.errores.map(e => `
          <div style="margin-bottom:6px;font-size:12px">
            <span style="background:#fee2e2;color:#b91c1c;padding:2px 8px;border-radius:4px;font-size:11px;font-weight:700;margin-right:8px">${e.source}</span>
            <span style="color:#7f1d1d">${e.mensaje}</span>
          </div>`).join('')}
      </div>` : ''

    const bloqueFinanciero = (resumen.modo === 'diario' && resumen.datosFinancieros)
      ? this._construirSeccionFinanciera(resumen.datosFinancieros)
      : ''

    return `<!DOCTYPE html>
<html lang="es">
<body style="margin:0;padding:20px;background:#eef2f7;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif">
<div style="max-width:640px;margin:0 auto">

  <table width="100%" cellpadding="0" cellspacing="0" border="0"
    style="background:linear-gradient(135deg,#1e2a5e 0%,#1a56db 100%);border-radius:12px 12px 0 0">
    <tr>
      <td style="padding:26px 32px">
        <div style="color:#a5c0ff;font-size:10px;letter-spacing:3px;text-transform:uppercase;font-weight:600">
          Sistema ETL · UQ · Análisis de Algoritmos 2026
        </div>
        <div style="color:#fff;font-size:20px;font-weight:700;margin:8px 0 4px">
          📊&nbsp; Resumen de Ejecución ETL
        </div>
        <div style="color:#93c5fd;font-size:12px">
          ${estadoIcono} ${modoLabel}&ensp;·&ensp;${resumen.fecha}&ensp;·&ensp;${duracion}
        </div>
      </td>
      <td style="padding:26px 32px 26px 0;text-align:right;vertical-align:middle;white-space:nowrap">
        <div style="background:${estadoColor};color:#fff;font-size:10px;font-weight:700;padding:6px 14px;border-radius:20px;letter-spacing:1px">
          ${estadoTexto}
        </div>
        <div style="color:#6ea8fe;font-size:10px;margin-top:8px;line-height:1.5">
          ${fechaHora}<br>Hora Colombia
        </div>
      </td>
    </tr>
  </table>

  <div style="background:#fff;padding:28px 32px;border-radius:0 0 12px 12px;box-shadow:0 8px 30px rgba(0,0,0,0.09)">

    <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-bottom:20px">
      <tr>
        <td align="center" style="padding:16px 6px;background:#eff6ff;border-radius:8px">
          <div style="font-size:28px;font-weight:700;color:#1d4ed8;line-height:1">${totalExtraidos}</div>
          <div style="font-size:10px;color:#6b7280;text-transform:uppercase;letter-spacing:1px;margin-top:5px">Extraídos</div>
        </td>
        <td width="10">&nbsp;</td>
        <td align="center" style="padding:16px 6px;background:#f0fdf4;border-radius:8px">
          <div style="font-size:28px;font-weight:700;color:#16a34a;line-height:1">${totalInsertados}</div>
          <div style="font-size:10px;color:#6b7280;text-transform:uppercase;letter-spacing:1px;margin-top:5px">Nuevos en BD</div>
        </td>
        <td width="10">&nbsp;</td>
        <td align="center" style="padding:16px 6px;background:#f9fafb;border-radius:8px;border:1px solid #e5e7eb">
          <div style="font-size:28px;font-weight:700;color:#9ca3af;line-height:1">${totalOmitidos}</div>
          <div style="font-size:10px;color:#6b7280;text-transform:uppercase;letter-spacing:1px;margin-top:5px">Ya en BD</div>
        </td>
      </tr>
    </table>

    ${bloqueOmitidos}

    <div style="font-size:11px;font-weight:700;color:#1e2a5e;text-transform:uppercase;letter-spacing:1px;margin-bottom:10px">
      Detalle por fuente de datos
    </div>
    <table width="100%" cellpadding="0" cellspacing="0" border="0"
      style="border-collapse:collapse;border:1px solid #e5e7eb;border-radius:8px;overflow:hidden">
      <thead>
        <tr style="background:#1e2a5e">
          <th style="padding:10px 16px;color:#dae3ff;text-align:left;font-size:11px;font-weight:600;letter-spacing:0.5px">FUENTE</th>
          <th style="padding:10px 16px;color:#dae3ff;text-align:right;font-size:11px;font-weight:600">EXTRAÍDOS</th>
          <th style="padding:10px 16px;color:#dae3ff;text-align:right;font-size:11px;font-weight:600">NUEVOS EN BD</th>
          <th style="padding:10px 16px;color:#dae3ff;text-align:right;font-size:11px;font-weight:600">YA EXISTÍAN</th>
        </tr>
      </thead>
      <tbody>
        ${filasFuentes}
        ${filaTotales}
      </tbody>
    </table>

    ${bloqueErrores}
    ${bloqueFinanciero}

  </div>

  <table width="100%" cellpadding="0" cellspacing="0" border="0">
    <tr>
      <td style="padding:14px 32px;text-align:center">
        <p style="color:#9ca3af;font-size:10px;margin:0;line-height:1.8">
          ETL Financiero Automatizado · Universidad del Quindío · Análisis de Algoritmos 2026<br>
          Generado el ${fechaHora}
        </p>
      </td>
    </tr>
  </table>

</div>
</body>
</html>`
  }

  // ── Sección de resumen financiero (solo modo diario) ────────────────────

  _construirSeccionFinanciera(datos) {
    const { accionesPerf, etfPerf, indicesPerf } = datos

    const rendBadge = (r) => {
      if (r === null || r === undefined) return '<span style="color:#9ca3af">—</span>'
      const n = parseFloat(r)
      if (n > 0)  return `<span style="color:#16a34a;font-weight:700">▲ ${n.toFixed(2)}%</span>`
      if (n < 0)  return `<span style="color:#dc2626;font-weight:700">▼ ${Math.abs(n).toFixed(2)}%</span>`
      return `<span style="color:#9ca3af">→ 0.00%</span>`
    }

    const thS = (align = 'left') =>
      `padding:8px 12px;background:#f1f5f9;color:#6b7280;font-size:10px;letter-spacing:0.5px;` +
      `text-align:${align};font-weight:600;text-transform:uppercase;border-bottom:1px solid #e2e8f0`

    const tdS = (align = 'left') =>
      `padding:9px 12px;border-bottom:1px solid #f0f4f8;font-size:12px;text-align:${align}`

    const tblStyle =
      'border-collapse:collapse;border:1px solid #e5e7eb;border-radius:8px;overflow:hidden'

    // ── Índices BVC
    const tablaIndices = indicesPerf.length === 0 ? '' : `
      <div style="margin-bottom:20px">
        <div style="font-size:11px;color:#6b7280;font-weight:700;letter-spacing:1px;margin-bottom:8px">ÍNDICES BVC</div>
        <table width="100%" cellpadding="0" cellspacing="0" border="0" style="${tblStyle}">
          <thead><tr>
            <th style="${thS('left')}">Índice</th>
            <th style="${thS('right')}">Valor</th>
            <th style="${thS('right')}">Var. Día</th>
          </tr></thead>
          <tbody>
            ${indicesPerf.map((r, i) => `
              <tr style="background:${i % 2 === 0 ? '#fff' : '#f8fafc'}">
                <td style="${tdS('left')};color:#374151">${r.nombre}</td>
                <td style="${tdS('right')};color:#374151;font-weight:600">${(r.valor ?? 0).toLocaleString('es-CO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                <td style="${tdS('right')}">${rendBadge(r.variacion)}</td>
              </tr>`).join('')}
          </tbody>
        </table>
      </div>`

    // ── Top 5 alzas / bajas BVC
    const top5 = accionesPerf.slice(0, 5)
    const bot5 = [...accionesPerf].sort((a, b) => a.rendimiento - b.rendimiento).slice(0, 5)

    const filaAccion = (r, i) => `
      <tr style="background:${i % 2 === 0 ? '#fff' : '#f8fafc'}">
        <td style="${tdS('left')};font-family:monospace;font-weight:700;color:#1e2a5e">${r.symbol}</td>
        <td style="${tdS('right')};color:#374151">${(r.close ?? 0).toLocaleString('es-CO')}</td>
        <td style="${tdS('right')}">${rendBadge(r.rendimiento)}</td>
      </tr>`

    const tablaAcciones = accionesPerf.length === 0 ? '' : `
      <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-bottom:20px">
        <tr>
          <td style="vertical-align:top;padding-right:6px" width="50%">
            <div style="font-size:11px;color:#16a34a;font-weight:700;letter-spacing:1px;margin-bottom:8px">▲ MAYORES ALZAS · BVC</div>
            <table width="100%" cellpadding="0" cellspacing="0" border="0" style="${tblStyle}">
              <thead><tr>
                <th style="${thS('left')}">Symbol</th>
                <th style="${thS('right')}">Cierre (COP)</th>
                <th style="${thS('right')}">Rend.</th>
              </tr></thead>
              <tbody>${top5.map(filaAccion).join('')}</tbody>
            </table>
          </td>
          <td style="vertical-align:top;padding-left:6px" width="50%">
            <div style="font-size:11px;color:#dc2626;font-weight:700;letter-spacing:1px;margin-bottom:8px">▼ MAYORES BAJAS · BVC</div>
            <table width="100%" cellpadding="0" cellspacing="0" border="0" style="${tblStyle}">
              <thead><tr>
                <th style="${thS('left')}">Symbol</th>
                <th style="${thS('right')}">Cierre (COP)</th>
                <th style="${thS('right')}">Rend.</th>
              </tr></thead>
              <tbody>${bot5.map(filaAccion).join('')}</tbody>
            </table>
          </td>
        </tr>
      </table>`

    // ── ETFs Yahoo Finance
    const tablaEtfs = etfPerf.length === 0 ? '' : `
      <div style="margin-bottom:8px">
        <div style="font-size:11px;color:#6b7280;font-weight:700;letter-spacing:1px;margin-bottom:8px">ETFs GLOBALES · Yahoo Finance (USD)</div>
        <table width="100%" cellpadding="0" cellspacing="0" border="0" style="${tblStyle}">
          <thead><tr>
            <th style="${thS('left')}">ETF</th>
            <th style="${thS('right')}">Cierre (USD)</th>
            <th style="${thS('right')}">Rend. Diario</th>
          </tr></thead>
          <tbody>
            ${etfPerf.map((r, i) => `
              <tr style="background:${i % 2 === 0 ? '#fff' : '#f8fafc'}">
                <td style="${tdS('left')};font-family:monospace;font-weight:700;color:#1e2a5e">${r.symbol}</td>
                <td style="${tdS('right')};color:#374151;font-weight:600">$${(r.close ?? 0).toFixed(2)}</td>
                <td style="${tdS('right')}">${rendBadge(r.rendimiento)}</td>
              </tr>`).join('')}
          </tbody>
        </table>
      </div>`

    return `
      <div style="margin-top:28px;border-top:2px solid #eef2f7;padding-top:24px">
        <div style="font-size:11px;font-weight:700;color:#1e2a5e;text-transform:uppercase;letter-spacing:1px;margin-bottom:18px">
          📈 Resumen Financiero del Día
        </div>
        ${tablaIndices}
        ${tablaAcciones}
        ${tablaEtfs}
        <p style="font-size:10px;color:#9ca3af;margin-top:10px;line-height:1.5">
          * Rendimiento diario = (cierre − apertura) / apertura × 100.
          Precios BVC en COP · ETFs en USD · Variación índices: cierre hoy vs. ayer (BVC).
        </p>
      </div>`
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
