# ETL Financiero — Instrucciones de Proyecto

Proyecto académico universitario para la materia **Análisis de Algoritmos** — UQ (UQVirtual).
Construye un sistema ETL (Extracción, Transformación y Carga) de datos financieros
históricos usando Playwright, PostgreSQL y node-cron.

## Contexto del Proyecto (Requerimiento 1)

El objetivo es construir un pipeline ETL completamente automatizado que:
- Descargue **5+ años de datos OHLCV diarios** (2021-01-01 hasta hoy)
- Para un portafolio de **22 activos mínimo** (20 requeridos por el enunciado)
- Unifique todo en una sola tabla `stock_data` en PostgreSQL
- Ejecute algoritmos de **limpieza de datos**: forward fill, interpolación lineal, eliminación de anomalías
- Maneje **diferencias de calendarios bursátiles** entre Colombia (BVC) y EE.UU. (NYSE/NASDAQ)
- Se ejecute automáticamente con **node-cron** (después del cierre del mercado colombiano)

Ver documentación completa en `docs/` (organizada en 3 capítulos: `01-proyecto/`, `02-datos/`, `03-ingenieria/`).

## Fuentes de Datos

### Fuente 1: BVC (Bolsa de Valores de Colombia)

Es una **SPA React** (`bvc.com.co`) — requiere Playwright con `blockResources: false`.
La selección de fecha usa **react-date-picker** (inputs `name="year"/"month"/"day"`),
no un `<select>` dropdown. Usar `page.fill()`, no `page.type()`.

El scraper extrae **dos sub-tabs en un mismo ciclo de navegador**:

#### Sub-tab 1 — Mercado Local (Contado)
```
URL: https://www.bvc.com.co/mercado-local-en-linea?tab=renta-variable_mercado-local
```
Tabla con **11 columnas** — OHLCV completo:

| Col | Dato BVC | Campo BD |
|---|---|---|
| 0 | Nemotécnico | `symbol` |
| 1 | Último precio | `close` |
| 3 | Volúmenes (COP) | `volume` |
| 6 | Precio apertura | `open` |
| 7 | Precio máximo | `high` |
| 8 | Precio mínimo | `low` |

Retorna `~31 activos` por día hábil. Los valores de precio están en COP sin decimales
(ej. `2755`). El volumen es monetario en COP y puede tener decimales (ej. `119957390825`).

#### Sub-tab 2 — Mercado Global Colombiano (MGC)
```
URL: https://www.bvc.com.co/mercado-local-en-linea?tab=renta-variable_mercado-global-colombiano
```
Tabla con **7 columnas** — **sin Open/High/Low**:

| Col | Dato BVC | Campo BD |
|---|---|---|
| 0 | Nemotécnico | `symbol` |
| 1 | Último precio | `close` |
| 3 | Volúmenes (COP) | `volume` |
| 6 | Emisor / Nombre | `emisor` |

Como no hay O/H/L, se asigna `open = high = low = close` al guardar en `stock_data`.
Retorna `~22–49 activos` (ETFs y acciones internacionales en COP, ej. `CSPXCO`, `VOOCO`).

#### API pública que devuelve `extraerPorFecha(fecha)`
```js
const { local, global } = await scraper.extraerPorFecha('2026/03/20')
// local.raw, local.formatted
// global.raw, global.formatted
```

### Fuente 2: Yahoo Finance
- **URL histórico**: `https://finance.yahoo.com/quote/{SYMBOL}/history/`
- **API CSV**: `https://query1.finance.yahoo.com/v7/finance/download/{SYMBOL}?period1={UNIX}&period2={UNIX}&interval=1d&events=history`
- Usada para ETFs globales: VOO, SPY, QQQ, IVV, EEM, GLD
- Datos ya en formato CSV con columnas: Date, Open, High, Low, Close*, Volume

## Portafolio de 22 Activos

### Acciones colombianas (BVC Mercado Local)
`ECOPETROL`, `ISA`, `GEB`, `PFCIBEST`, `CIBEST`, `PROMIGAS`, `CELSIA`, `CORFICOLCF`, `PFGRUPSURA`, `GRUPOSURA`, `NUTRESA`, `BOGOTA`

### ETFs globales (Yahoo Finance)
`VOO`, `SPY`, `QQQ`, `IVV`, `EEM`, `GLD`

### Índices BVC (referencia)
`MSCI COLCAP`, `COLIR`, `COLTES`, `COLIBR`

## Stack Tecnológico

- **Runtime**: Node.js con ES Modules (`import`/`export`, `"type": "module"` en package.json)
- **Scraping**: Playwright (`chromium`) — extracción manual y explícita, sin librerías financieras de alto nivel
- **Base de datos**: PostgreSQL mediante la librería `pg` (Pool de conexiones)
- **Automatización**: `node-cron` para tareas programadas
- **Notificaciones**: `nodemailer` para envío de resumen ETL por email (Gmail SMTP)
- **Config**: `dotenv` para variables de entorno desde `.env`

## Estilo de Código

- **Sin punto y coma** al final de las líneas
- **ES Modules** en todos los archivos: `import`/`export`, nunca `require`/`module.exports`
- Nombres de archivo en `kebab-case` (ej. `cron.job.js`, `env.config.js`)
- Comentarios en **español**
- Errores capturados con `try/catch` y registrados con el logger interno (`src/utils/logger.js`)

## Estructura de Carpetas

```
etl-financiero/
├── app.js                    ← Punto de entrada
├── .env                      ← Variables de entorno (no commitear)
├── docs/                     ← Documentación organizada en capítulos
│   ├── README.md             ← Índice maestro del "libro"
│   ├── 01-proyecto/          ← Contexto académico (sin código)
│   │   ├── requerimiento-1-etl.md
│   │   ├── portafolio-activos.md
│   │   └── glosario.md
│   ├── 02-datos/             ← Fuentes de datos: URLs, columnas, comportamiento
│   │   ├── fuentes-datos.md  ← BVC + Yahoo Finance
│   │   └── bvc-mercado-global-colombiano.md ← Detalle del tab MGC
│   └── 03-ingenieria/        ← Diseño técnico del sistema
│       └── arquitectura.md
├── scripts/                  ← Scripts de prueba y desarrollo
│   ├── test-bvc-acciones.js  ← Prueba local + MGC en consola
│   ├── test-yahoo-etf.js     ← Prueba Yahoo Finance ETFs
│   ├── test-calendar.js      ← Prueba calendario bursátil
│   └── test-email.js         ← Prueba envío de email
└── src/
    ├── config/env.config.js  ← Variables leídas con dotenv
    ├── core/
    │   ├── base.scraper.js   ← Clase BaseScraper (Playwright wrapper con retry)
    │   └── index.js          ← Re-exporta BaseScraper
    ├── db/
    │   ├── connection.js     ← Pool de PostgreSQL
    │   └── schema.js         ← Creación de tablas
    ├── calendar/
    │   ├── holidays-co.js    ← Festivos Colombia 2021-2026 (Ley 51 de 1983)
    │   ├── holidays-us.js    ← Festivos NYSE 2021-2026
    │   ├── trading-calendar.js ← Clase TradingCalendar
    │   └── index.js
    ├── scrapers/
    │   ├── bvc-acciones.scraper.js  ← Mercado Local + MGC (extraerPorFecha)
    │   ├── bvc-indices.scraper.js   ← Índices accionarios BVC
    │   ├── yahoo-etf.scraper.js     ← ETFs globales (fetch nativo, sin Playwright)
    │   └── scraper.js               ← FinancialScraper legacy (por eliminar)
    ├── notifications/
    │   ├── email.service.js  ← EmailService — resumen ETL por email
    │   └── index.js
    ├── services/
    │   ├── extraction.service.js ← ExtractionService — orquesta scrapers
    │   └── index.js
    ├── etl/
    │   ├── etl-orchestrator.js ← EtlOrchestrator — pipeline principal
    │   └── index.js
    ├── jobs/cron.job.js      ← Wrapper delgado para node-cron
    ├── errors/index.js       ← Errores personalizados del scraper
    └── utils/logger.js       ← Logging con timestamps
```

## Reglas de Scraping Ético

- Siempre incluir `await this.wait(2500)` entre acciones (mínimo 500 ms)
- `headless: true` salvo que se depure visualmente
- Solo acceder a URLs públicas sin autenticación
- No simular clics masivos ni saltarse captchas
- `userAgent` fijado en BaseScraper como herramienta académica

## Base de Datos

- Tabla principal: `stock_data` con columnas `symbol, date, source, open, close, high, low, volume, inserted_at`
- `source VARCHAR(30) NOT NULL` — identifica la fuente de extracción:
  - `'bvc-local'` — BVC Mercado Local (Contado)
  - `'bvc-global'` — BVC Mercado Global Colombiano
  - `'yahoo-finance'` — Yahoo Finance ETFs
  - `'bvc-indices'` — BVC Índices Accionarios
- `inserted_at TIMESTAMPTZ DEFAULT NOW()` — timestamp real de auditoría (cuándo se insertó el registro)
- `UNIQUE (symbol, date, source)` — restricción de unicidad (permite mismo símbolo de diferentes fuentes)
- Usar `ON CONFLICT (symbol, date, source) DO NOTHING` para evitar duplicados (pipeline idempotente)
- Siempre usar el pool exportado desde `src/db/connection.js`, nunca crear clientes directos
- Consultas siempre con placeholders `$1, $2` — nunca interpolación directa (prevenir SQL injection)

## Algoritmos de Limpieza de Datos

Al transformar datos del scraper aplicar en orden:
1. **Parseo de fechas** → formato ISO `YYYY-MM-DD`
2. **Limpieza de números** → `replace(/,/g, '')` antes de `parseFloat()`
3. **Eliminar filas con NaN** → `filter(r => !isNaN(r.open))`
4. **Anomalías** → eliminar filas con `open/high/low/close <= 0` o `high < low`
5. **Forward fill** → para huecos < 5% de la serie
6. **Interpolación lineal** → para huecos del 5–20%
7. **Eliminación** → para huecos > 20% (registrar warning en logger)

Complejidad de limpieza por símbolo: **O(n)** donde n = número de registros.

## Comandos

```bash
npm start                              # Arranca el cron (modo scheduler)
node app.js --now                      # Ejecuta ETL del día anterior
node app.js --fecha 2026/03/20         # Ejecuta ETL para una fecha específica
node app.js --rango 2026/03/17 2026/03/21  # Ejecuta ETL para un rango
node app.js --backfill                 # Backfill histórico desde 2021-01-01
npm run db:init                        # Crea/recrea la tabla en PostgreSQL
```

## Restricciones Académicas

- **Prohibido** usar librerías financieras de alto nivel (`yfinance`, `alpha-vantage`, `pandas-datareader`, etc.)
- Toda extracción debe ser manual/explícita mediante Playwright o `fetch` nativo
- El proyecto no tiene fines comerciales ni de lucro
- Siempre justificar la **complejidad algorítmica** ($O(n)$, $O(n \log n)$, etc.) de los algoritmos implementados

## Variables de Entorno — Notificaciones Email

El módulo de notificaciones usa Gmail SMTP. Variables en `.env`:

```
MAIL_HOST=smtp.gmail.com
MAIL_PORT=587
MAIL_SECURE=false
MAIL_USER=<correo>
MAIL_PASS=<app-password>
MAIL_FROM="ETL Financiero <noreply@dominio>"
MAIL_TO=<correo-destino>
```

Si no hay config SMTP → el sistema usa un stub que solo loguea (no se rompe).

## Estado del Proyecto

### ✅ Completado
- **Scraper BVC Mercado Local** — `src/scrapers/bvc-acciones.scraper.js` (31 acciones, OHLCV completo)
- **Scraper BVC Mercado Global Colombiano** — integrado en `bvc-acciones.scraper.js` (22+ activos, close+volume)
- **Scraper BVC Índices** — `src/scrapers/bvc-indices.scraper.js` (MSCI COLCAP, COLIR, COLTES, COLIBR)
- **Scraper Yahoo Finance ETFs** — `src/scrapers/yahoo-etf.scraper.js` (6 ETFs × 1309+ días, fetch nativo)
- **BaseScraper** — `src/core/base.scraper.js` (Playwright wrapper con retry)
- **Calendario Bursátil** — `src/calendar/` (festivos COL Ley 51 + NYSE 2021-2026, clase TradingCalendar)
- **Schema BD** — `src/db/schema.js` (columnas `source` + `inserted_at`, UNIQUE symbol/date/source)
- **StockRepository** — `src/db/stock-repository.js` (insertarRegistros, existeFecha, contarRegistros, resumenPorFuente)
- **EmailService** — `src/notifications/email.service.js` (resumen HTML por email, stub si no hay SMTP)
- **ExtractionService** — `src/services/extraction.service.js` (orquesta scrapers con DI)
- **EtlOrchestrator** — `src/etl/etl-orchestrator.js` (pipeline: fecha, rango, backfill, diario + email)
- **CLI mejorado** — `app.js` (composición raíz + `--fecha`, `--rango`, `--backfill`, `--now`, `--help`)
- **Cron rewrite** — `src/jobs/cron.job.js` (wrapper delgado que delega al orquestador)
- **Documentación** — reorganizada en 3 capítulos (`docs/01-proyecto/`, `02-datos/`, `03-ingenieria/`)
- **Informe final** — `docs/informe-final.md` (entrega académica con diagramas Mermaid)
- **Tests de consola** — `scripts/test-bvc-acciones.js`, `scripts/test-yahoo-etf.js`, `scripts/test-calendar.js`, `scripts/test-email.js`

### ❌ Pendiente
- **Backfill histórico** — ejecutar `node app.js --backfill` para cargar 5 años de datos
- **Forward fill / interpolación** — algoritmos de limpieza de datos (post-carga)
- **Análisis estadístico** — correlaciones, volatilidad, rendimientos (Requerimiento 2+)

## Informe Final — Reglas de edición

El archivo `docs/informe-final.md` es el **documento de entrega académica** del proyecto.

**REGLA CRÍTICA:** Solo modificar `docs/informe-final.md` cuando el usuario lo solicite
explícitamente con frases como "actualiza el informe", "agrega al informe" o "modifica
el informe". **Nunca** editarlo como efecto secundario de otros cambios de código.

El informe incluye:
- Portada con autores (Andres Felipe Villarraga Arango + 2 compañeros)
- Descripción del portafolio (22 activos: 12 BVC + 6 ETFs + 4 índices)
- Fuentes de datos con decisiones técnicas justificadas
- Diagramas Mermaid: flujo ETL, clases, secuencia BVC, pipeline de limpieza
- Resultados verificados con datos reales
- Justificación de complejidad algorítmica $O(n)$
- Estado de avance del proyecto
