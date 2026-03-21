# Arquitectura del Sistema

> Visión completa del sistema ETL desde el código hasta la base de datos.

---

## Vista de alto nivel

```mermaid
flowchart TB
    subgraph EXTERNAL["🌐 Fuentes Externas"]
        BVC["BVC\nbvc.com.co"]
        YF["Yahoo Finance\nfinance.yahoo.com"]
    end

    subgraph APP["🖥️ Aplicación Node.js"]
        subgraph ENTRY["Punto de entrada"]
            APPJS["app.js\n──────\n--now → runETL()\nsin flag → startCronJob()"]
        end

        subgraph JOBS["src/jobs/"]
            CRON["cron.job.js\n──────\nrunETL()\nloadData()\nstartCronJob()"]
        end

        subgraph CORE["src/core/"]
            BASE["base.scraper.js\n──────\nstart() / close()\ngoto() / click()\nevaluate()\nwaitForSelector()"]
        end

        subgraph SCRAPERS["src/scrapers/"]
            FS["scraper.js\n──────\nFinancialScraper\nextractFinancialData(symbol)"]
        end

        subgraph CONFIG["src/config/"]
            ENV["env.config.js\n──────\nTARGET_URL\nDB_HOST, DB_PORT\nDB_NAME, DB_USER\nDB_PASSWORD\nCRON_SCHEDULE"]
        end

        subgraph DB_MOD["src/db/"]
            CONN["connection.js\n──────\nPool PostgreSQL\nexport pool"]
            SCHEMA["schema.js\n──────\nCREATE TABLE stock_data\n(npm run db:init)"]
        end

        subgraph UTILS["src/utils/"]
            LOG["logger.js\n──────\nScraperLogger\nLogLevel.INFO/DEBUG/WARN/ERROR"]
        end

        subgraph ERRORS["src/errors/"]
            ERR["index.js\n──────\nBrowserNotInitializedError\nNavigationError\nSelectorNotFoundError\nRetryLimitError"]
        end
    end

    subgraph STORAGE["💾 Almacenamiento"]
        PG[("PostgreSQL\nstock_data\n─────────\n22+ símbolos\n5+ años\n≈27.720 filas")]
    end

    APPJS --> CRON
    CRON --> FS
    FS --> BASE
    BASE --> BVC
    BASE --> YF
    CRON --> CONN
    CONN --> PG
    FS --> ENV
    BASE --> LOG
    BASE --> ERR
    FS --> LOG
    SCHEMA --> CONN
```

---

## Diagrama de clases

```mermaid
classDiagram
    class BaseScraper {
        +config: Object
        +browser: Browser
        +page: Page
        +context: BrowserContext
        +logger: ScraperLogger
        +start()
        +close()
        +goto(url)
        +waitForSelector(sel)
        +wait(ms)
        +evaluate(fn, args)
        +getText(sel)
        +getAttribute(sel, attr)
        +click(sel)
        +type(sel, text)
        +exists(sel)
        +screenshot(path)
        +onAfterStart()
        +onBeforeClose()
        -_withRetry(fn)
        -_setupResourceBlocking()
    }

    class FinancialScraper {
        +symbol: string
        +extractFinancialData(symbol)
        +onAfterStart()
        -_extract()
        -_extractRows()
    }

    class ScraperLogger {
        +name: string
        +level: LogLevel
        +info(msg)
        +warn(msg)
        +error(msg)
        +debug(msg)
        -_format(level, msg)
    }

    BaseScraper <|-- FinancialScraper : extends
    BaseScraper --> ScraperLogger : usa
    FinancialScraper --> BaseScraper : hereda métodos
```

---

## Flujo de ejecución completo (secuencia)

```mermaid
sequenceDiagram
    actor DEV as 👨‍💻 Desarrollador
    participant CLI as Terminal
    participant APP as app.js
    participant CRON as cron.job.js
    participant SCR as FinancialScraper
    participant PW as Playwright<br/>Chromium
    participant WEB as Sitio Web
    participant POOL as pg.Pool
    participant DB as PostgreSQL

    DEV->>CLI: node app.js --now
    CLI->>APP: ejecutar con --now
    APP->>CRON: runETL()
    
    loop Para cada símbolo del portafolio
        CRON->>SCR: extractFinancialData('ECOPETROL')
        SCR->>PW: chromium.launch({ headless: true })
        PW-->>SCR: browser iniciado
        SCR->>WEB: goto(TARGET_URL)
        WEB-->>SCR: página HTML cargada
        SCR->>WEB: waitForSelector('table tbody')
        SCR->>SCR: wait(2500) — scraping ético
        SCR->>WEB: evaluate() → extraer DOM
        WEB-->>SCR: [{date, open, high, low, close, volume}]
        SCR->>SCR: Transformar (limpiar datos)
        SCR->>PW: close()
        SCR-->>CRON: rows[] limpios
        
        CRON->>POOL: pool.query(INSERT ... ON CONFLICT DO NOTHING)
        POOL->>DB: insertar fila
        DB-->>POOL: OK (o skip si duplicado)
    end
    
    CRON-->>APP: pipeline completado
    APP-->>CLI: process.exit(0)
```

---

## Estructura de carpetas anotada

```
etl-financiero/
│
├── app.js                       ← Punto de entrada. Lee --now o inicia cron
├── package.json                 ← "type": "module" (ES Modules)
├── .env                         ← Variables de entorno (NO commitear)
│
├── docs/                        ← 📚 Esta documentación
│   ├── README.md
│   ├── glosario.md
│   ├── requerimiento-1-etl.md
│   ├── arquitectura.md          ← Este archivo
│   ├── fuentes-datos.md
│   └── portafolio-activos.md
│
└── src/
    ├── config/
    │   └── env.config.js        ← Lee .env con dotenv, exporta { env }
    │
    ├── core/
    │   ├── base.scraper.js      ← Clase BaseScraper (Playwright wrapper)
    │   └── index.js             ← Re-exporta BaseScraper
    │
    ├── db/
    │   ├── connection.js        ← Pool de pg, exporta { pool }
    │   └── schema.js            ← CREATE TABLE stock_data (npm run db:init)
    │
    ├── scrapers/
    │   └── scraper.js           ← FinancialScraper extiende BaseScraper
    │
    ├── jobs/
    │   └── cron.job.js          ← Pipeline ETL + scheduler node-cron
    │
    ├── errors/
    │   └── index.js             ← Errores personalizados del scraper
    │
    └── utils/
        └── logger.js            ← Logger con timestamps y niveles
```

---

## Variables de entorno (.env)

```env
# Base de datos
DB_HOST=localhost
DB_PORT=5432
DB_NAME=etl_financiero
DB_USER=postgres
DB_PASSWORD=tu_password

# Scraping
TARGET_URL=https://www.bvc.com.co/mercado-local-en-linea?tab=renta_variable

# Scheduler (expresión cron)
# Ejemplo: todos los días de semana a las 7:00 PM
CRON_SCHEDULE=0 19 * * 1-5
```

---

## Decisiones de diseño

### ¿Por qué BaseScraper como clase base?
Centraliza el ciclo de vida del navegador y los reintentos. Todos los scrapers concretos heredan automáticamente headless, retry, logging y bloqueo de recursos. Agregar un nuevo scraper es solo extender y sobreescribir `_extract()`.

### ¿Por qué Pool en vez de Client?
Un Pool reutiliza conexiones TCP a PostgreSQL. Con un Client por cada query, se pagaría el costo de handshake en cada inserción. Con Pool de 10 conexiones, el sistema puede hacer 10 inserciones en paralelo sin overhead.

### ¿Por qué ON CONFLICT DO NOTHING?
Hace el pipeline idempotente: si se ejecuta dos veces el mismo día, no crea duplicados. Es más eficiente que hacer un SELECT primero para verificar existencia ($O(1)$ vs $O(\log n)$ del índice UNIQUE).

### ¿Por qué ES Modules (import/export)?
Es el estándar moderno de JavaScript. Permite tree-shaking, top-level await y es más legible. Compatible con Node.js 14+ y todos los browsers modernos.
