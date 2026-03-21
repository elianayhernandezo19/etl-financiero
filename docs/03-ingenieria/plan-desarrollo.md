# Plan de Desarrollo — ETL Financiero

> Estado: **En ejecución**
> Última actualización: 2026-03-21

---

## Resumen

Reestructurar el sistema ETL aplicando principios SOLID, inyección de dependencias,
y agregar tres capacidades nuevas:

1. **Calendario bursátil** — módulo que conoce los festivos de Colombia y EE.UU. para saber qué días son hábiles
2. **Auditoría en BD** — columna `source` (fuente de extracción) e `inserted_at` (timestamp real de inserción)
3. **Notificaciones por email** — resumen automático al terminar cada ejecución ETL
4. **Orquestador flexible** — modos: fecha única, rango de fechas, backfill histórico, cron diario

---

## Decisiones técnicas

| Decisión | Valor |
|---|---|
| Schema BD | DROP + CREATE (no hay datos que preservar) |
| `created_at` | Se renombra a `inserted_at` (más semántico para auditoría) |
| Columna `source` | `VARCHAR(30) NOT NULL` — identifica de dónde vino cada registro |
| UNIQUE constraint | Cambia de `(symbol, date)` → `(symbol, date, source)` |
| Email | Gmail SMTP con `nodemailer`, credenciales solo en `.env` |
| Módulo de correo | Si no hay config SMTP configurada → stub que solo loguea (no rompe el sistema) |

### Valores de `source` por fuente

| Fuente | Valor en BD |
|---|---|
| BVC Mercado Local (Contado) | `bvc-local` |
| BVC Mercado Global Colombiano | `bvc-global` |
| Yahoo Finance ETFs | `yahoo-finance` |
| BVC Índices Accionarios | `bvc-indices` |

---

## Fases de implementación

### FASE 0 — Documentación del Plan ✅

- [x] Crear este documento (`plan-desarrollo.md`)
- [x] Actualizar `copilot-instructions.md` con estado del proyecto
- [x] Actualizar `docs/README.md` con enlace a este plan

### FASE 1 — Módulo de Calendario Bursátil (`src/calendar/`) ✅

- [x] `src/calendar/holidays-co.js` — festivos Colombia 2021–2026 (Ley 51 de 1983)
- [x] `src/calendar/holidays-us.js` — festivos NYSE 2021–2026
- [x] `src/calendar/trading-calendar.js` — clase `TradingCalendar`:
  - `esDiaBursatilColombia(fecha)` → boolean
  - `esDiaBursatilUSA(fecha)` → boolean
  - `generarDiasBursatiles(desde, hasta, mercado)` → string[]
  - `siguienteDiaBursatil(fecha, mercado)` → string
- [x] `src/calendar/index.js` — re-exportaciones
- [x] `scripts/test-calendar.js` — verificación en consola

### FASE 2 — Schema BD + Repositorio (`src/db/`) ✅

- [x] Modificar `src/db/schema.js` — agregar `source`, renombrar `created_at` → `inserted_at`
- [x] Crear `src/db/stock-repository.js` — clase `StockRepository`:
  - `insertarRegistros(registros, source)` → `{ insertados, omitidos }`
  - `existeFecha(symbol, fecha)` → boolean
  - `obtenerFechasCargadas(symbol)` → `Set<string>`
  - `contarRegistros(symbol?)` → number
  - `resumenPorFuente()` → `{ source, count }[]`
- [x] Crear `src/db/index.js` — re-exportar pool + StockRepository

### FASE 3 — Notificaciones por Email (`src/notifications/`) ✅

- [x] `npm install nodemailer`
- [x] Modificar `src/config/env.config.js` — agregar variables SMTP
- [x] Crear `src/notifications/email.service.js` — clase `EmailService`:
  - `enviarResumenETL(resumen)` — envía tabla HTML con resultados
  - Si falla el envío → loguea WARN, no interrumpe el sistema
- [x] Crear `src/notifications/index.js`
- [x] Crear `scripts/test-email.js` — verificar config SMTP

### FASE 4 — Servicio de Extracción (`src/services/`) ✅

- [x] Crear `src/services/extraction.service.js` — clase `ExtractionService`:
  - Recibe scrapers como dependencias (DI)
  - `extraerBvcPorFecha(fecha)` → `{ local, global }`
  - `extraerEtfsPorRango(desde, hasta)` → `{ [symbol]: formatted[] }`
  - `extraerIndicesPorFecha(fecha)` → `formatted[]`
- [x] Crear `src/services/index.js`

### FASE 5 — Orquestador ETL (`src/etl/`) ✅

- [x] Crear `src/etl/etl-orchestrator.js` — clase `EtlOrchestrator`:
  - Constructor: `{ extractionService, stockRepository, tradingCalendar, emailService, logger }`
  - `ejecutarFecha(fecha)` — extrae + inserta con `source` + envía email
  - `ejecutarRango(desde, hasta)` — itera días bursátiles
  - `ejecutarBackfill()` — desde 2021-01-01 hasta hoy
  - `ejecutarDiario()` — día hábil anterior
- [x] Crear `src/etl/index.js`

### FASE 6 — CLI + Cron (`app.js`, `src/jobs/`) ✅

- [x] Reescribir `app.js` — composición raíz + CLI:
  - `--now` — ejecuta ETL una vez (día anterior)
  - `--fecha 2026/03/20` — fecha específica
  - `--rango 2026/03/17 2026/03/21` — rango de fechas
  - `--backfill` — histórico completo desde 2021-01-01
  - Sin flags → modo cron (scheduler)
- [x] Reescribir `src/jobs/cron.job.js` — wrapper delgado que delega al orquestador

### FASE 7 — Documentación Técnica ✅

- [x] Actualizar `copilot-instructions.md` — estado del proyecto actualizado
- [x] Actualizar `plan-desarrollo.md` — checkboxes marcados

---

## Estructura de carpetas resultado

```
src/
├── calendar/
│   ├── holidays-co.js          ← Festivos Colombia 2021-2026
│   ├── holidays-us.js          ← Festivos USA 2021-2026
│   ├── trading-calendar.js     ← Clase TradingCalendar
│   └── index.js
├── config/
│   └── env.config.js           ← MODIFICAR — agregar vars SMTP
├── core/
│   ├── base.scraper.js
│   └── index.js
├── db/
│   ├── connection.js
│   ├── schema.js               ← MODIFICAR — source + inserted_at
│   ├── stock-repository.js     ← NUEVO
│   └── index.js
├── errors/
│   └── index.js
├── etl/
│   ├── etl-orchestrator.js     ← NUEVO
│   └── index.js
├── jobs/
│   └── cron.job.js             ← REESCRIBIR
├── notifications/
│   ├── email.service.js        ← NUEVO
│   └── index.js
├── scrapers/
│   ├── bvc-acciones.scraper.js
│   ├── bvc-indices.scraper.js
│   ├── yahoo-etf.scraper.js
│   └── scraper.js              ← eliminar (legacy)
├── services/
│   ├── extraction.service.js   ← NUEVO
│   └── index.js
└── utils/
    └── logger.js
```

## Principios SOLID aplicados

| Principio | Aplicación |
|---|---|
| **S** — Single Responsibility | `EmailService` solo envía emails, `StockRepository` solo persiste datos, `TradingCalendar` solo resuelve días hábiles |
| **O** — Open/Closed | Nuevos scrapers o notificadores se agregan sin modificar el orquestador |
| **L** — Liskov Substitution | Todos los scrapers comparten interfaz compatible (`extraerPorFecha`) |
| **I** — Interface Segregation | Repository expone solo métodos necesarios, EmailService solo `enviarResumenETL()` |
| **D** — Dependency Inversion | El orquestador recibe abstracciones inyectadas (scrapers, email, repo, calendar) |

## Verificación final

```bash
# Fase 1
node scripts/test-calendar.js

# Fase 2
npm run db:init
# SQL: SELECT source, COUNT(*) FROM stock_data GROUP BY source

# Fase 3
node scripts/test-email.js

# Fase 6
node app.js --fecha 2026/03/20
node app.js --rango 2026/03/17 2026/03/21
node app.js --now
node app.js --backfill
npm start  # cron diario
```
