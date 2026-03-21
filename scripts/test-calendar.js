/**
 * test-calendar.js
 * Verificación visual del módulo de calendario bursátil.
 *
 * Uso:
 *   node scripts/test-calendar.js
 *   node scripts/test-calendar.js 2026-03
 */
import {
  TradingCalendar,
  MERCADO,
  obtenerFestivosColombia,
  obtenerFestivosUSA,
} from '../src/calendar/index.js'

const calendar = new TradingCalendar()

// ── 1. Mostrar festivos completos ──────────────────────────────────────────
console.log('\n════════════════════════════════════════════════════')
console.log('  FESTIVOS COLOMBIA 2021–2026 (Ley 51 de 1983)')
console.log('════════════════════════════════════════════════════')
const festivosCO = [...obtenerFestivosColombia()].sort()
for (let anio = 2021; anio <= 2026; anio++) {
  const delAnio = festivosCO.filter(f => f.startsWith(`${anio}-`))
  console.log(`\n  ${anio} (${delAnio.length} festivos):`)
  delAnio.forEach(f => console.log(`    ${f}`))
}
console.log(`\n  TOTAL: ${festivosCO.length} festivos`)

console.log('\n════════════════════════════════════════════════════')
console.log('  FESTIVOS NYSE 2021–2026')
console.log('════════════════════════════════════════════════════')
const festivosUS = [...obtenerFestivosUSA()].sort()
for (let anio = 2021; anio <= 2026; anio++) {
  const delAnio = festivosUS.filter(f => f.startsWith(`${anio}-`))
  console.log(`\n  ${anio} (${delAnio.length} festivos):`)
  delAnio.forEach(f => console.log(`    ${f}`))
}
console.log(`\n  TOTAL: ${festivosUS.length} festivos`)

// ── 2. Días bursátiles de marzo 2026 (o mes pasado por argumento) ─────────
const mesArg = process.argv[2] || '2026-03'
const [anioMes, mesMes] = mesArg.split('-').map(Number)
const ultimoDia = new Date(anioMes, mesMes, 0).getDate()
const desde = `${mesArg}-01`
const hasta = `${mesArg}-${String(ultimoDia).padStart(2, '0')}`

console.log('\n════════════════════════════════════════════════════')
console.log(`  DÍAS BURSÁTILES — ${mesArg}`)
console.log('════════════════════════════════════════════════════')

const diasCO = calendar.generarDiasBursatiles(desde, hasta, MERCADO.COLOMBIA)
const diasUSA = calendar.generarDiasBursatiles(desde, hasta, MERCADO.USA)

console.log(`\n  Colombia (BVC): ${diasCO.length} días`)
diasCO.forEach(d => console.log(`    ${d}  ${nombreDiaSemana(d)}`))

console.log(`\n  EE.UU. (NYSE): ${diasUSA.length} días`)
diasUSA.forEach(d => console.log(`    ${d}  ${nombreDiaSemana(d)}`))

// ── 3. Verificación de día específico ──────────────────────────────────────
console.log('\n════════════════════════════════════════════════════')
console.log('  VERIFICACIÓN RÁPIDA')
console.log('════════════════════════════════════════════════════')

const hoy = new Date()
const hoyISO = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}-${String(hoy.getDate()).padStart(2, '0')}`

console.log(`\n  Hoy: ${hoyISO} (${nombreDiaSemana(hoyISO)})`)
console.log(`    ¿Día bursátil Colombia? ${calendar.esDiaBursatilColombia(hoyISO) ? 'SÍ ✅' : 'NO ❌'}`)
console.log(`    ¿Día bursátil USA?      ${calendar.esDiaBursatilUSA(hoyISO) ? 'SÍ ✅' : 'NO ❌'}`)

const sigCO = calendar.siguienteDiaBursatil(hoyISO, MERCADO.COLOMBIA)
const sigUSA = calendar.siguienteDiaBursatil(hoyISO, MERCADO.USA)
console.log(`    Siguiente día BVC:  ${sigCO} (${nombreDiaSemana(sigCO)})`)
console.log(`    Siguiente día NYSE: ${sigUSA} (${nombreDiaSemana(sigUSA)})`)

const antCO = calendar.anteriorDiaBursatil(hoyISO, MERCADO.COLOMBIA)
const antUSA = calendar.anteriorDiaBursatil(hoyISO, MERCADO.USA)
console.log(`    Anterior día BVC:   ${antCO} (${nombreDiaSemana(antCO)})`)
console.log(`    Anterior día NYSE:  ${antUSA} (${nombreDiaSemana(antUSA)})`)

// ── 4. Semana Santa 2026 (verificación clave) ─────────────────────────────
console.log('\n════════════════════════════════════════════════════')
console.log('  SEMANA SANTA 2026 (verificación)')
console.log('════════════════════════════════════════════════════')
const semanaSanta = ['2026-03-30', '2026-03-31', '2026-04-01', '2026-04-02', '2026-04-03', '2026-04-04', '2026-04-05']
semanaSanta.forEach(f => {
  const bvcOk = calendar.esDiaBursatilColombia(f) ? '  ABIERTO' : '  CERRADO'
  const nyseOk = calendar.esDiaBursatilUSA(f) ? '  ABIERTO' : '  CERRADO'
  console.log(`  ${f} (${nombreDiaSemana(f)})  BVC:${bvcOk}  NYSE:${nyseOk}`)
})

console.log('\n════════════════════════════════════════════════════\n')

// ── Utilidad ───────────────────────────────────────────────────────────────
function nombreDiaSemana(fechaISO) {
  const [y, m, d] = fechaISO.split('-').map(Number)
  const dias = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']
  return dias[new Date(y, m - 1, d).getDay()]
}
