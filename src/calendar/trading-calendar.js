/**
 * trading-calendar.js
 * Clase TradingCalendar — determina días hábiles bursátiles para Colombia (BVC) y EE.UU. (NYSE).
 *
 * Un día es hábil si:
 *   1. No es fin de semana (sábado o domingo)
 *   2. No es festivo del mercado correspondiente
 *
 * Complejidad:
 *   - esDiaBursatil(): O(1) — lookup en Set
 *   - generarDiasBursatiles(): O(n) donde n = días en el rango
 */
import { esFestivoColombia } from './holidays-co.js'
import { esFestivoUSA } from './holidays-us.js'

// Mercados soportados
export const MERCADO = {
  COLOMBIA: 'colombia',
  USA: 'usa',
}

export class TradingCalendar {

  /**
   * Verifica si una fecha es día bursátil en Colombia (BVC).
   * @param {string} fechaISO — formato 'YYYY-MM-DD'
   * @returns {boolean}
   */
  esDiaBursatilColombia(fechaISO) {
    return this._esDiaHabil(fechaISO, esFestivoColombia)
  }

  /**
   * Verifica si una fecha es día bursátil en EE.UU. (NYSE/NASDAQ).
   * @param {string} fechaISO — formato 'YYYY-MM-DD'
   * @returns {boolean}
   */
  esDiaBursatilUSA(fechaISO) {
    return this._esDiaHabil(fechaISO, esFestivoUSA)
  }

  /**
   * Verifica si una fecha es día bursátil para un mercado dado.
   * @param {string} fechaISO — formato 'YYYY-MM-DD'
   * @param {string} mercado — 'colombia' | 'usa'
   * @returns {boolean}
   */
  esDiaBursatil(fechaISO, mercado) {
    if (mercado === MERCADO.COLOMBIA) return this.esDiaBursatilColombia(fechaISO)
    if (mercado === MERCADO.USA) return this.esDiaBursatilUSA(fechaISO)
    throw new Error(`Mercado no soportado: ${mercado}`)
  }

  /**
   * Genera lista de días bursátiles entre dos fechas (inclusive).
   * @param {string} desde — formato 'YYYY-MM-DD'
   * @param {string} hasta — formato 'YYYY-MM-DD'
   * @param {string} mercado — 'colombia' | 'usa'
   * @returns {string[]} — array de fechas ISO
   */
  generarDiasBursatiles(desde, hasta, mercado) {
    const dias = []
    const cursor = this._parsearFecha(desde)
    const fin = this._parsearFecha(hasta)

    while (cursor <= fin) {
      const iso = this._formatISO(cursor)
      if (this.esDiaBursatil(iso, mercado)) {
        dias.push(iso)
      }
      cursor.setDate(cursor.getDate() + 1)
    }

    return dias
  }

  /**
   * Retorna el siguiente día bursátil después de la fecha dada.
   * @param {string} fechaISO — formato 'YYYY-MM-DD'
   * @param {string} mercado — 'colombia' | 'usa'
   * @returns {string} — fecha ISO del siguiente día hábil
   */
  siguienteDiaBursatil(fechaISO, mercado) {
    const cursor = this._parsearFecha(fechaISO)
    cursor.setDate(cursor.getDate() + 1)

    // Máximo 10 días adelante (para evitar loop infinito en caso de error)
    for (let i = 0; i < 10; i++) {
      const iso = this._formatISO(cursor)
      if (this.esDiaBursatil(iso, mercado)) {
        return iso
      }
      cursor.setDate(cursor.getDate() + 1)
    }

    throw new Error(`No se encontró día bursátil después de ${fechaISO}`)
  }

  /**
   * Retorna el día bursátil anterior a la fecha dada.
   * @param {string} fechaISO — formato 'YYYY-MM-DD'
   * @param {string} mercado — 'colombia' | 'usa'
   * @returns {string} — fecha ISO del día hábil anterior
   */
  anteriorDiaBursatil(fechaISO, mercado) {
    const cursor = this._parsearFecha(fechaISO)
    cursor.setDate(cursor.getDate() - 1)

    for (let i = 0; i < 10; i++) {
      const iso = this._formatISO(cursor)
      if (this.esDiaBursatil(iso, mercado)) {
        return iso
      }
      cursor.setDate(cursor.getDate() - 1)
    }

    throw new Error(`No se encontró día bursátil antes de ${fechaISO}`)
  }

  // ── Métodos privados ──────────────────────────────────────────────────

  _esDiaHabil(fechaISO, esFestivo) {
    const date = this._parsearFecha(fechaISO)
    const diaSemana = date.getDay()
    // 0 = domingo, 6 = sábado
    if (diaSemana === 0 || diaSemana === 6) return false
    return !esFestivo(fechaISO)
  }

  _parsearFecha(fechaISO) {
    const [y, m, d] = fechaISO.split('-').map(Number)
    return new Date(y, m - 1, d)
  }

  _formatISO(date) {
    const y = date.getFullYear()
    const m = String(date.getMonth() + 1).padStart(2, '0')
    const d = String(date.getDate()).padStart(2, '0')
    return `${y}-${m}-${d}`
  }
}
