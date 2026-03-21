/**
 * yahoo-etf.scraper.js
 * ──────────────────────────────────────────────────────────────────────────────
 * Extrae datos OHLCV históricos de ETFs globales desde Yahoo Finance.
 *
 * ESTRATEGIA
 *   Usa `fetch` nativo con la API v8 de Yahoo Finance (JSON).
 *   No requiere Playwright ni navegador — solo HTTP.
 *   Sin librerías de terceros para datos financieros (restricción académica).
 *
 * API UTILIZADA
 *   https://query2.finance.yahoo.com/v8/finance/chart/{SYMBOL}
 *     ?range=5y        → últimos 5 años
 *     &interval=1d     → datos diarios
 *
 * RESPUESTA JSON (estructura simplificada)
 *   chart.result[0].timestamp          → array de timestamps Unix
 *   chart.result[0].indicators.quote[0].open/high/low/close/volume
 *   chart.result[0].indicators.adjclose[0].adjclose → cierre ajustado
 *
 * PORTAFOLIO DE ETFs
 *   VOO, SPY, QQQ, IVV, EEM, GLD
 *
 * Complejidad: O(n) por símbolo donde n = días del período.
 * Para el portafolio completo: O(S × n) donde S = 6 ETFs.
 */

import { BaseScraper } from '../core/index.js'

// ── Constantes ────────────────────────────────────────────────────────────────

const YAHOO_API_BASE = 'https://query2.finance.yahoo.com/v8/finance/chart'

/** Headers necesarios para que Yahoo Finance acepte la petición */
const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36',
  'Accept': 'application/json, text/plain, */*',
  'Accept-Language': 'en-US,en;q=0.9',
  'Origin': 'https://finance.yahoo.com',
  'Referer': 'https://finance.yahoo.com/',
}

/** ETFs globales del portafolio */
export const PORTAFOLIO_ETFS = ['VOO', 'SPY', 'QQQ', 'IVV', 'EEM', 'GLD']

/**
 * Período de 5 años.
 * Las fechas se convierten a timestamps Unix para la API.
 */
const PERIODO = {
  desde: '2021-01-01',
  hasta: new Date().toISOString().split('T')[0],   // hoy
}

// ── Helper de fechas ──────────────────────────────────────────────────────────

const toUnix  = (isoDate) => Math.floor(new Date(isoDate).getTime() / 1000)
const fromUnix = (ts)     => new Date(ts * 1000).toISOString().split('T')[0]

// ── Scraper ───────────────────────────────────────────────────────────────────

export class YahooEtfScraper extends BaseScraper {
  /**
   * @param {Object}  [options]
   * @param {boolean} [options.headless=true]
   */
  constructor(options = {}) {
    // blockResources da igual — no lanzamos navegador para esta fuente
    super({
      headless:       true,
      blockResources: true,
      defaultTimeout: 30000,
      retryAttempts:  3,
      ...options,
    })
  }

  // ── Sobrescritura de wait() ──────────────────────────────────────────────
  // BaseScraper.wait() usa page.waitForTimeout() que requiere navegador activo.
  // YahooEtfScraper usa fetch (sin navegador), por eso usamos setTimeout.

  wait(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms))
  }

  // ── API pública ─────────────────────────────────────────────────────────────

  /**
   * Extrae el histórico de UN símbolo ETF.
   *
   * Complejidad: O(n) donde n = días del período.
   *
   * @param {string} symbol  - Ej: 'VOO'
   * @param {string} [desde] - ISO 'YYYY-MM-DD', default 2021-01-01
   * @param {string} [hasta] - ISO 'YYYY-MM-DD', default hoy
   * @returns {Promise<{ raw: Array, formatted: Array }>}
   */
  async extraerSimbolo(symbol, desde = PERIODO.desde, hasta = PERIODO.hasta) {
    this.logger.info(`Descargando histórico: ${symbol} (${desde} → ${hasta})`)

    const url = this._buildUrl(symbol, desde, hasta)
    const data = await this._fetchConRetry(url, symbol)

    if (!data) return { raw: [], formatted: [] }

    const raw       = this._parsearRespuesta(symbol, data)
    const formatted = this._formatear(raw)

    this.logger.info(`${symbol}: ${formatted.length} registros extraídos`)
    return { raw, formatted }
  }

  /**
   * Extrae el histórico de TODOS los ETFs del portafolio.
   * Respeta un delay entre peticiones para scraping ético.
   *
   * Complejidad: O(S × n) donde S = 6 ETFs, n = días del período.
   *
   * @param {string} [desde] - ISO 'YYYY-MM-DD'
   * @param {string} [hasta] - ISO 'YYYY-MM-DD'
   * @returns {Promise<{ [symbol]: { raw, formatted } }>}
   */
  async extraerPortafolio(desde = PERIODO.desde, hasta = PERIODO.hasta) {
    const resultados = {}
    for (const symbol of PORTAFOLIO_ETFS) {
      resultados[symbol] = await this.extraerSimbolo(symbol, desde, hasta)
      await this.wait(2500)   // pausa ética entre peticiones
    }
    return resultados
  }

  // ── Lógica interna ──────────────────────────────────────────────────────────

  _buildUrl(symbol, desde, hasta) {
    const p1 = toUnix(desde)
    // period2 debe ser el día siguiente a medianoche UTC para que Yahoo incluya
    // el día «hasta» completo. Si period1 == period2, la ventana es 0 y devuelve vacío.
    const p2 = toUnix(hasta) + 86400
    return `${YAHOO_API_BASE}/${symbol}?period1=${p1}&period2=${p2}&interval=1d&includeAdjustedClose=true`
  }

  /**
   * Realiza el fetch con reintentos ante errores temporales de red.
   * Complejidad: O(1) por intento.
   */
  async _fetchConRetry(url, symbol) {
    let lastError
    for (let intento = 1; intento <= this.config.retryAttempts; intento++) {
      try {
        const res = await fetch(url, { headers: HEADERS })

        if (!res.ok) {
          // 401/403 = Yahoo bloquea la solicitud
          if (res.status === 401 || res.status === 403) {
            this.logger.warn(`${symbol}: acceso denegado (HTTP ${res.status}) en intento ${intento}`)
          } else {
            this.logger.warn(`${symbol}: HTTP ${res.status} en intento ${intento}`)
          }
          lastError = new Error(`HTTP ${res.status}`)
          await this.wait(3000 * intento)
          continue
        }

        const json = await res.json()
        return json
      } catch (err) {
        lastError = err
        this.logger.warn(`${symbol}: error de red en intento ${intento} — ${err.message}`)
        await this.wait(3000 * intento)
      }
    }

    this.logger.error(`${symbol}: fallaron todos los reintentos — ${lastError?.message}`)
    return null
  }

  /**
   * Parsea la respuesta JSON de la API v8 de Yahoo Finance
   * y devuelve un array de registros OHLCV con fechas ISO.
   * Elimina duplicados de fecha (Yahoo a veces repite el último día).
   *
   * Complejidad: O(n) — una pasada sobre los n timestamps.
   *
   * @param {string} symbol
   * @param {Object} json
   * @returns {Array}
   */
  _parsearRespuesta(symbol, json) {
    const result = json?.chart?.result?.[0]
    if (!result) {
      this.logger.warn(`${symbol}: respuesta vacía o estructura inesperada`)
      return []
    }

    const timestamps = result.timestamp ?? []
    const quote      = result.indicators?.quote?.[0] ?? {}
    const adjclose   = result.indicators?.adjclose?.[0]?.adjclose ?? []

    const fechasVistas = new Set()

    // O(n) — recorrer todos los días de una vez
    return timestamps.map((ts, i) => ({
      symbol,
      date:   fromUnix(ts),
      open:   quote.open?.[i]   ?? null,
      high:   quote.high?.[i]   ?? null,
      low:    quote.low?.[i]    ?? null,
      close:  adjclose[i]       ?? quote.close?.[i] ?? null,   // preferir ajustado
      volume: quote.volume?.[i] ?? null,
    })).filter((r) => {
      if (r.close === null || isNaN(r.close) || r.close <= 0) return false
      if (fechasVistas.has(r.date)) return false   // eliminar duplicados de fecha
      fechasVistas.add(r.date)
      return true
    })
  }

  /**
   * Transforma los registros crudos al esquema stock_data.
   * Redondea precios a 4 decimales (USD tienen centavos).
   *
   * Complejidad: O(n)
   *
   * @param {Array} raw
   * @returns {Array}
   */
  _formatear(raw) {
    return raw.map((r) => ({
      symbol: r.symbol,
      date:   r.date,
      open:   r.open   !== null ? parseFloat(r.open.toFixed(4))   : null,
      high:   r.high   !== null ? parseFloat(r.high.toFixed(4))   : null,
      low:    r.low    !== null ? parseFloat(r.low.toFixed(4))    : null,
      close:  r.close  !== null ? parseFloat(r.close.toFixed(4))  : null,
      volume: r.volume,
    })).filter((r) => r.open !== null && r.high !== null && r.low !== null)
  }

  /**
   * Fecha de inicio predeterminada del proyecto.
   */
  static get DESDE() { return PERIODO.desde }
}
