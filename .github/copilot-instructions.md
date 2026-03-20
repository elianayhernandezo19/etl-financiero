# ETL Financiero — Instrucciones de Proyecto

Proyecto académico universitario para la materia **Análisis de Algoritmos**.
Construye un sistema ETL (Extracción, Transformación y Carga) de datos financieros
históricos usando Playwright, PostgreSQL y node-cron.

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
└── src/
    ├── config/env.config.js  ← Variables leídas con dotenv
    ├── db/
    │   ├── connection.js     ← Pool de PostgreSQL
    │   └── schema.js         ← Creación de tablas
    ├── scrapers/scraper.js   ← Extracción Playwright
    ├── jobs/cron.job.js      ← Pipeline ETL + cron
    └── utils/logger.js       ← Logging con timestamps
```

## Reglas de Scraping Ético

- Siempre incluir `delay()` entre acciones (mínimo 2000 ms)
- `headless: true` salvo que se depure visualmente
- Solo acceder a URLs públicas sin autenticación
- No simular clics masivos ni saltarse captchas
- Usar `userAgent` identificable como herramienta académica

## Base de Datos

- Tabla principal: `stock_data` con columnas `symbol, date, open, close, high, low, volume`
- Usar `ON CONFLICT (symbol, date) DO NOTHING` para evitar duplicados
- Siempre usar el pool exportado desde `src/db/connection.js`, nunca crear clientes directos

## Comandos

```bash
npm start          # Arranca el cron
node app.js --now  # Ejecuta el ETL una vez de inmediato
npm run db:init    # Crea la tabla en PostgreSQL
```

## Restricciones Académicas

- **Prohibido** usar librerías financieras de alto nivel (`yfinance`, `alpha-vantage`, etc.)
- Toda extracción debe ser manual/explícita mediante Playwright o `fetch`
- El proyecto no tiene fines comerciales ni de lucro
