/**
 * holidays-co.js
 * Festivos oficiales de Colombia 2021–2026.
 *
 * Fuente: Ley 51 de 1983 — festivos fijos y trasladables al lunes siguiente.
 * Incluye festivos religiosos calculados a partir de la fecha de Pascua (algoritmo de Gauss).
 *
 * Complejidad: O(1) por consulta (lookup en Set).
 */

// ── Algoritmo de Gauss para calcular Domingo de Pascua ─────────────────────
function calcularPascua(anio) {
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
  const mes = Math.floor((h + l - 7 * m + 114) / 31)
  const dia = ((h + l - 7 * m + 114) % 31) + 1
  return new Date(anio, mes - 1, dia)
}

// ── Utilidades de fecha ────────────────────────────────────────────────────
function formatISO(date) {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function sumarDias(date, dias) {
  const nueva = new Date(date)
  nueva.setDate(nueva.getDate() + dias)
  return nueva
}

// Ley 51 de 1983: si el festivo no cae lunes, se traslada al lunes siguiente
function trasladarAlLunes(date) {
  const dia = date.getDay() // 0=dom, 1=lun, ..., 6=sab
  if (dia === 1) return date // ya es lunes
  if (dia === 0) return sumarDias(date, 1) // dom → lun
  // mar(2)→+6, mie(3)→+5, jue(4)→+4, vie(5)→+3, sab(6)→+2
  return sumarDias(date, (8 - dia) % 7)
}

// ── Generar festivos de un año ─────────────────────────────────────────────
function generarFestivosAnio(anio) {
  const pascua = calcularPascua(anio)
  const festivos = []

  // ── Festivos FIJOS (no se trasladan) ──
  festivos.push(new Date(anio, 0, 1))   // 1 enero — Año Nuevo
  festivos.push(new Date(anio, 4, 1))   // 1 mayo — Día del Trabajo
  festivos.push(new Date(anio, 6, 20))  // 20 julio — Independencia de Colombia
  festivos.push(new Date(anio, 7, 7))   // 7 agosto — Batalla de Boyacá
  festivos.push(new Date(anio, 11, 8))  // 8 diciembre — Inmaculada Concepción
  festivos.push(new Date(anio, 11, 25)) // 25 diciembre — Navidad

  // ── Festivos TRASLADABLES al lunes (Ley 51 de 1983) ──
  festivos.push(trasladarAlLunes(new Date(anio, 0, 6)))   // Reyes Magos (6 ene)
  festivos.push(trasladarAlLunes(new Date(anio, 2, 19)))   // San José (19 mar)
  festivos.push(trasladarAlLunes(new Date(anio, 5, 29)))   // San Pedro y San Pablo (29 jun)
  festivos.push(trasladarAlLunes(new Date(anio, 7, 15)))   // Asunción de la Virgen (15 ago)
  festivos.push(trasladarAlLunes(new Date(anio, 9, 12)))   // Día de la Raza (12 oct)
  festivos.push(trasladarAlLunes(new Date(anio, 10, 1)))   // Todos los Santos (1 nov)
  festivos.push(trasladarAlLunes(new Date(anio, 10, 11)))  // Independencia de Cartagena (11 nov)

  // ── Festivos basados en PASCUA ──
  // Jueves Santo y Viernes Santo (NO se trasladan — son fechas fijas relativas a Pascua)
  festivos.push(sumarDias(pascua, -3)) // Jueves Santo (Pascua - 3)
  festivos.push(sumarDias(pascua, -2)) // Viernes Santo (Pascua - 2)

  // Festivos religiosos post-Pascua TRASLADABLES al lunes
  festivos.push(trasladarAlLunes(sumarDias(pascua, 43)))  // Ascensión del Señor (Pascua + 43)
  festivos.push(trasladarAlLunes(sumarDias(pascua, 64)))  // Corpus Christi (Pascua + 64)
  festivos.push(trasladarAlLunes(sumarDias(pascua, 71)))  // Sagrado Corazón (Pascua + 71)

  return festivos.map(formatISO)
}

// ── Generar Set con todos los festivos 2021–2026 ──────────────────────────
const FESTIVOS_COLOMBIA = new Set()

for (let anio = 2021; anio <= 2026; anio++) {
  for (const fecha of generarFestivosAnio(anio)) {
    FESTIVOS_COLOMBIA.add(fecha)
  }
}

/**
 * Verifica si una fecha es festivo en Colombia.
 * @param {string} fechaISO — formato 'YYYY-MM-DD'
 * @returns {boolean}
 */
export function esFestivoColombia(fechaISO) {
  return FESTIVOS_COLOMBIA.has(fechaISO)
}

/**
 * Retorna el Set completo de festivos (para depuración).
 * @returns {Set<string>}
 */
export function obtenerFestivosColombia() {
  return FESTIVOS_COLOMBIA
}
