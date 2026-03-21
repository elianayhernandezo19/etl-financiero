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

Ver documentación completa en `docs/`.

## Fuentes de Datos

### Fuente 1: BVC (Bolsa de Valores de Colombia)
- **URL**: `https://www.bvc.com.co/mercado-local-en-linea?tab=renta_variable`
- **Sección**: Renta variable → Mercado local → Contado
- **Filtro de fecha**: Selector dropdown en UI (un día a la vez)
- **Datos**: Nemotécnico, Último precio (close), Precio apertura (open), Precio máximo (high), Precio mínimo (low), Volúmenes
- Requiere Playwright para cargar JavaScript dinámico

### Fuente 2: Yahoo Finance
- **URL histórico**: `https://finance.yahoo.com/quote/{SYMBOL}/history/`
- **API CSV**: `https://query1.finance.yahoo.com/v7/finance/download/{SYMBOL}?period1={UNIX}&period2={UNIX}&interval=1d&events=history`
- Usada para ETFs globales: VOO, SPY, QQQ, IVV, EEM, GLD
- Datos ya en formato CSV con columnas: Date, Open, High, Low, Close*, Volume

## Portafolio de 22 Activos

### Acciones colombianas (BVC)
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
├── docs/                     ← Documentación del proyecto
│   ├── README.md
│   ├── glosario.md           ← Términos financieros y técnicos
│   ├── requerimiento-1-etl.md
│   ├── arquitectura.md
│   ├── fuentes-datos.md      ← BVC + Yahoo Finance detallado
│   └── portafolio-activos.md ← Los 22 activos del portafolio
└── src/
    ├── config/env.config.js  ← Variables leídas con dotenv
    ├── core/
    │   ├── base.scraper.js   ← Clase BaseScraper (Playwright wrapper con retry)
    │   └── index.js          ← Re-exporta BaseScraper
    ├── db/
    │   ├── connection.js     ← Pool de PostgreSQL
    │   └── schema.js         ← Creación de tablas
    ├── scrapers/scraper.js   ← FinancialScraper extiende BaseScraper
    ├── jobs/cron.job.js      ← Pipeline ETL + cron
    ├── errors/index.js       ← Errores personalizados del scraper
    └── utils/logger.js       ← Logging con timestamps
```

## Reglas de Scraping Ético

- Siempre incluir `await this.wait(2500)` entre acciones (mínimo 2000 ms)
- `headless: true` salvo que se depure visualmente
- Solo acceder a URLs públicas sin autenticación
- No simular clics masivos ni saltarse captchas
- `userAgent` fijado en BaseScraper como herramienta académica

## Base de Datos

- Tabla principal: `stock_data` con columnas `symbol, date, open, close, high, low, volume`
- `UNIQUE (symbol, date)` — restricción de unicidad
- Usar `ON CONFLICT (symbol, date) DO NOTHING` para evitar duplicados (pipeline idempotente)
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
npm start           # Arranca el cron
node app.js --now   # Ejecuta el ETL una vez de inmediato
npm run db:init     # Crea la tabla en PostgreSQL
```

## Restricciones Académicas

- **Prohibido** usar librerías financieras de alto nivel (`yfinance`, `alpha-vantage`, `pandas-datareader`, etc.)
- Toda extracción debe ser manual/explícita mediante Playwright o `fetch` nativo
- El proyecto no tiene fines comerciales ni de lucro
- Siempre justificar la **complejidad algorítmica** ($O(n)$, $O(n \log n)$, etc.) de los algoritmos implementados
