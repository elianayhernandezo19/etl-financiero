/**
 * holidays-us.js
 * Festivos de la Bolsa de Valores de Nueva York (NYSE) 2021–2026.
 *
 * Fuente: NYSE Holiday Schedule — https://www.nyse.com/markets/hours-calendars
 * Regla especial: si un festivo cae sábado, se observa el viernes anterior;
 *                 si cae domingo, se observa el lunes siguiente.
 *
 * Complejidad: O(1) por consulta (lookup en Set).
 */

// ── Utilidades de fecha ────────────────────────────────────────────────────
function formatISO(date) {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

// Ajustar festivo que cae fin de semana (regla NYSE)
function ajustarFinDeSemana(date) {
  const dia = date.getDay()
  if (dia === 6) { // sábado → viernes anterior
    date.setDate(date.getDate() - 1)
  } else if (dia === 0) { // domingo → lunes siguiente
    date.setDate(date.getDate() + 1)
  }
  return date
}

// Calcular el enésimo día de la semana de un mes
// ej: nthWeekday(2026, 0, 1, 3) → tercer lunes de enero 2026 (MLK Day)
function nthWeekday(anio, mes, diaSemana, n) {
  const primero = new Date(anio, mes, 1)
  let offset = (diaSemana - primero.getDay() + 7) % 7
  const dia = 1 + offset + (n - 1) * 7
  return new Date(anio, mes, dia)
}

// ── Generar festivos NYSE de un año ────────────────────────────────────────
function generarFestivosAnio(anio) {
  const festivos = []

  // 1. New Year's Day — 1 de enero
  festivos.push(ajustarFinDeSemana(new Date(anio, 0, 1)))

  // 2. Martin Luther King Jr. Day — 3er lunes de enero
  festivos.push(nthWeekday(anio, 0, 1, 3))

  // 3. Presidents' Day — 3er lunes de febrero
  festivos.push(nthWeekday(anio, 1, 1, 3))

  // 4. Good Friday — Viernes Santo (Pascua - 2)
  // Algoritmo de Gauss para Pascua
  const a = anio % 19
  const b = Math.floor(anio / 100)
  const c = anio % 100
  const d = Math.floor(b / 4)
  const e = b % 4
  const f = Math.floor((b + 8) / 25)
  const g = Math.floor((b - f + 1) / 3)
  const h = (19 * a + b - d - g + 15) % 30
  const i = Math.floor(c / 4)
  const k = c % 4
  const l = (32 + 2 * e + 2 * i - h - k) % 7
  const m = Math.floor((a + 11 * h + 22 * l) / 451)
  const mesPascua = Math.floor((h + l - 7 * m + 114) / 31)
  const diaPascua = ((h + l - 7 * m + 114) % 31) + 1
  const pascua = new Date(anio, mesPascua - 1, diaPascua)
  const goodFriday = new Date(pascua)
  goodFriday.setDate(goodFriday.getDate() - 2)
  festivos.push(goodFriday)

  // 5. Memorial Day — último lunes de mayo
  // Buscar el último lunes: empezar desde el 31 y retroceder
  const ultimoDiaMayo = new Date(anio, 4, 31)
  const offsetMayo = (ultimoDiaMayo.getDay() - 1 + 7) % 7
  festivos.push(new Date(anio, 4, 31 - offsetMayo))

  // 6. Juneteenth — 19 de junio (observado desde 2022 en NYSE)
  if (anio >= 2022) {
    festivos.push(ajustarFinDeSemana(new Date(anio, 5, 19)))
  }

  // 7. Independence Day — 4 de julio
  festivos.push(ajustarFinDeSemana(new Date(anio, 6, 4)))

  // 8. Labor Day — 1er lunes de septiembre
  festivos.push(nthWeekday(anio, 8, 1, 1))

  // 9. Thanksgiving Day — 4to jueves de noviembre
  festivos.push(nthWeekday(anio, 10, 4, 4))

  // 10. Christmas Day — 25 de diciembre
  festivos.push(ajustarFinDeSemana(new Date(anio, 11, 25)))

  return festivos.map(formatISO)
}

// ── Generar Set con todos los festivos NYSE 2021–2026 ─────────────────────
const FESTIVOS_USA = new Set()

for (let anio = 2021; anio <= 2026; anio++) {
  for (const fecha of generarFestivosAnio(anio)) {
    FESTIVOS_USA.add(fecha)
  }
}

/**
 * Verifica si una fecha es festivo NYSE.
 * @param {string} fechaISO — formato 'YYYY-MM-DD'
 * @returns {boolean}
 */
export function esFestivoUSA(fechaISO) {
  return FESTIVOS_USA.has(fechaISO)
}

/**
 * Retorna el Set completo de festivos NYSE (para depuración).
 * @returns {Set<string>}
 */
export function obtenerFestivosUSA() {
  return FESTIVOS_USA
}
