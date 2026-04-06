# Informe Final — Sistema ETL de Datos Financieros Históricos

> **Materia:** Análisis de Algoritmos  
> **Universidad:** Universidad del Quindío (UQVirtual)  
> **Requerimiento:** 1 — Automatización del proceso de Extracción, Transformación y Carga (ETL)  
> **Fecha de entrega:** Marzo de 2026

---

## Autores

| # | Nombre completo | Código |
|---|---|---|
| 1 | Juan David Gutiérrez Pretel | — |
| 2 | Eliana Yiset Hernández Ortiz | — |
| 3 | Andres Felipe Villarraga Arango | — |

---

## Tabla de Contenido

1. [Introducción](#1-introducción)
2. [Marco Conceptual](#2-marco-conceptual)
3. [Portafolio de Activos](#3-portafolio-de-activos-22-activos)
4. [Fuentes de Datos](#4-fuentes-de-datos)
5. [Arquitectura del Sistema](#5-arquitectura-del-sistema)
6. [Diagramas de Ingeniería](#6-diagramas-de-ingeniería)
7. [Algoritmos y Complejidad](#7-algoritmos-y-análisis-de-complejidad)
8. [Modelo de Datos](#8-modelo-de-datos)
9. [Ejemplos de Código](#9-ejemplos-de-código-real)
10. [Resultados Obtenidos](#10-resultados-obtenidos)
11. [Stack Tecnológico y Despliegue](#11-stack-tecnológico-y-despliegue)
12. [Estructura del Repositorio](#12-estructura-del-repositorio)
13. [Prompts de IA Utilizados](#13-prompts-de-ia-utilizados)
14. [Conclusiones](#14-conclusiones)
15. [Referencias](#15-referencias)

---

> **Nota de migración:** este informe contiene secciones históricas sobre
> despliegue con Docker y procesos de CI que usaban `docker save`/`docker load`.
> Esas secciones se mantienen por referencia, pero en este repositorio la
> estrategia recomendada para despliegue es usar Render (ver `docs/03-ingenieria`)
> o un registro de contenedores moderno. Busca "Docker" en el documento para
> localizar los bloques históricos.

## 1. Introducción

### 1.1 Planteamiento del problema

Los datos financieros históricos son la materia prima fundamental para el análisis
cuantitativo de mercados. Sin embargo, acceder a estos datos de forma estructurada
presenta varios desafíos técnicos:

- La Bolsa de Valores de Colombia (**BVC**) no ofrece una API pública; su portal web
  es una **SPA (Single Page Application)** que carga datos dinámicamente con JavaScript.
- Los **calendarios bursátiles** de Colombia y Estados Unidos no coinciden, generando
  huecos en las series temporales al combinar activos de ambos mercados.
- Los datos crudos contienen anomalías, valores faltantes y formatos inconsistentes
  que requieren algoritmos de limpieza antes de ser útiles para el análisis.

### 1.2 Objetivo

Construir un sistema **ETL (Extract, Transform, Load)** completamente automatizado que:

1. **Extraiga** precios OHLCV diarios de 22 activos financieros desde dos fuentes web.
2. **Transforme** los datos aplicando algoritmos de limpieza con complejidad $O(n)$.
3. **Cargue** los datos limpios en una tabla unificada de PostgreSQL.
4. **Se ejecute automáticamente** cada día hábil mediante un scheduler (`node-cron`).

### 1.3 Alcance — Requerimiento 1

Este documento cubre exclusivamente el **Requerimiento 1** de la materia: la construcción
del pipeline ETL. Los requerimientos posteriores (análisis estadístico, correlaciones,
rendimientos) se construirán sobre los datos producidos por este sistema.

### 1.4 Flujo general del sistema

```mermaid
flowchart LR
    BVC["BVC\nbvc.com.co\nAcciones colombianas\n+ Índices"]
    YF["Yahoo Finance\nquery2.finance.yahoo.com\nETFs globales"]

    E["EXTRACCIÓN\nPlaywright + Chromium\nfetch nativo"]
    T["TRANSFORMACIÓN\nLimpieza O(n)\nNormalización"]
    L["CARGA\nPostgreSQL\nstock_data"]
    CRON["SCHEDULER\nnode-cron\nLun-Vie 16:05 COT"]

    BVC --> E
    YF --> E
    E --> T
    T --> L
    CRON -->|dispara diariamente| E
```

---

## 2. Marco Conceptual

### 2.1 Datos OHLCV

Cada día de negociación, un activo financiero produce cinco métricas estándar:

| Campo    | Nombre en español   | Descripción                        |
|----------|---------------------|------------------------------------|
| `open`   | Precio de apertura  | Primer precio negociado del día    |
| `high`   | Precio máximo       | Mayor precio alcanzado durante el día |
| `low`    | Precio mínimo       | Menor precio alcanzado durante el día |
| `close`  | Precio de cierre    | Último precio negociado del día    |
| `volume` | Volumen negociado   | Cantidad total transada (en COP o en unidades) |

Estos cinco campos conforman la **serie de tiempo financiera** $\{P_t\}_{t=1}^{T}$
que alimenta los algoritmos de análisis posterior.

### 2.2 ETL (Extract, Transform, Load)

Pipeline de ingeniería de datos compuesto por tres fases secuenciales:

```mermaid
flowchart LR
    subgraph E["EXTRACT"]
        E1["Descargar datos\nde la fuente web"]
    end
    subgraph T["TRANSFORM"]
        T1["Parsear fechas\ny números"]
        T2["Filtrar nulos\ny anomalías"]
        T3["Deduplicar\nregistros"]
    end
    subgraph L["LOAD"]
        L1["Insertar en\nPostgreSQL con\nON CONFLICT"]
    end
    E --> T --> L
```

### 2.3 Web Scraping

Técnica de extracción automatizada de datos desde páginas web. Se usa cuando no
existe una API pública disponible. En este proyecto se utiliza **Playwright**
(biblioteca de Microsoft para Node.js) que controla un navegador Chromium real,
capaz de ejecutar JavaScript y renderizar SPAs.

### 2.4 Calendario bursátil y desalineación temporal

Colombia (BVC) y Estados Unidos (NYSE/NASDAQ) tienen calendarios de festivos diferentes.
Esto genera **huecos** (valores faltantes) cuando se combinan series de ambos mercados:

| Situación | Ejemplo | Efecto |
|-----------|---------|--------|
| Festivo solo en Colombia | 20 de julio (Independencia) | Datos USA existen, Colombia no |
| Festivo solo en EE.UU. | 4 de julio (Independence Day) | Datos Colombia existen, USA no |
| Fin de semana | Sábados y domingos | Ningún mercado opera |

El sistema maneja esta complejidad con la clase `TradingCalendar`, que contiene
los festivos de ambos países (2021–2026) y genera correctamente las listas de
días bursátiles para cada mercado.

### 2.5 Complejidad algorítmica — Notación Big O

La notación Big O describe el crecimiento del tiempo de ejecución de un algoritmo
en función del tamaño de la entrada $n$:

| Notación       | Nombre              | Ejemplo en el proyecto                      |
|----------------|---------------------|---------------------------------------------|
| $O(1)$         | Constante           | Verificar si una fecha es festivo (lookup en `Set`) |
| $O(n)$         | Lineal              | Recorrer todos los registros para limpiarlos |
| $O(S \cdot n)$ | Lineal por símbolo  | Pipeline completo: $S$ activos × $n$ días   |

### 2.6 Idempotencia

Propiedad del sistema que garantiza que ejecutar la misma operación múltiples veces
produce el mismo resultado. En este proyecto, se logra mediante la restricción
`UNIQUE (symbol, date, source)` y la cláusula `ON CONFLICT DO NOTHING`:
si un registro ya existe, simplemente se omite sin error.

---

## 3. Portafolio de Activos (22 activos)

El portafolio seleccionado supera el mínimo de 20 activos requerido, incluyendo
tres categorías: acciones colombianas, ETFs globales e índices de referencia.

### 3.1 Acciones del Mercado Local — BVC (12 activos)

Fuente: **BVC Mercado Local (Contado)** — datos OHLCV completo en COP.

| # | Símbolo       | Empresa                     | Sector              |
|---|---------------|-----------------------------|----------------------|
| 1 | `ECOPETROL`   | Ecopetrol S.A.              | Energía / Petróleo   |
| 2 | `ISA`         | Interconexión Eléctrica S.A.| Energía / Transmisión|
| 3 | `GEB`         | Grupo de Energía de Bogotá  | Energía / Gas        |
| 4 | `PFCIBEST`    | Cementos Argos (Preferencial)| Construcción        |
| 5 | `CIBEST`      | Cementos Argos (Ordinaria)  | Construcción         |
| 6 | `PROMIGAS`    | Promigas S.A.               | Energía / Gas natural|
| 7 | `CELSIA`      | Celsia S.A. E.S.P.          | Energía / Eléctrica  |
| 8 | `CORFICOLCF`  | Corficolombiana             | Financiero           |
| 9 | `PFGRUPSURA`  | Grupo Sura (Preferencial)   | Financiero / Holding |
| 10| `GRUPOSURA`   | Grupo Sura (Ordinaria)      | Financiero / Holding |
| 11| `NUTRESA`     | Grupo Nutresa               | Consumo / Alimentos  |
| 12| `BOGOTA`      | Banco de Bogotá             | Financiero / Banca   |

### 3.2 ETFs Globales — Yahoo Finance (6 activos)

Fuente: **Yahoo Finance API v8** — datos OHLCV completo en USD.

| # | Símbolo | Nombre completo                     | Índice replicado |
|---|---------|-------------------------------------|-------------------|
| 13| `VOO`   | Vanguard S&P 500 ETF                | S&P 500           |
| 14| `SPY`   | SPDR S&P 500 ETF Trust              | S&P 500           |
| 15| `QQQ`   | Invesco QQQ Trust                   | NASDAQ-100        |
| 16| `IVV`   | iShares Core S&P 500 ETF            | S&P 500           |
| 17| `EEM`   | iShares MSCI Emerging Markets ETF   | MSCI Emerging     |
| 18| `GLD`   | SPDR Gold Shares                    | Precio del oro    |

### 3.3 Índices BVC — Referencia (4 activos)

Fuente: **BVC Índices Accionarios** — sin OHLCV individual, se registra el valor del índice.

| # | Símbolo        | Nombre completo                   | Tipo            |
|---|----------------|-----------------------------------|-----------------|
| 19| `MSCI COLCAP`  | MSCI Colombia Cap                 | Renta variable  |
| 20| `COLIR`        | Colombia Índice de Renta variable | Renta variable  |
| 21| `COLTES`       | Colombia TES Index                | Renta fija      |
| 22| `COLIBR`       | Colombia IBR Index                | Mercado monetario|

### 3.4 Distribución del portafolio

```mermaid
pie title Distribución del portafolio (22 activos)
    "Acciones BVC Colombia (12)" : 12
    "ETFs Globales Yahoo (6)" : 6
    "Índices BVC (4)" : 4
```

---

## 4. Fuentes de Datos

### 4.1 Bolsa de Valores de Colombia (BVC)

La BVC (`bvc.com.co`) es una **SPA construida en React**. El contenido de las tablas
se carga dinámicamente mediante JavaScript, lo que impide usar `fetch` directo y
obliga a utilizar un navegador automatizado.

#### 4.1.1 Sub-fuente A — Mercado Local (Contado)

```
URL: https://www.bvc.com.co/mercado-local-en-linea?tab=renta-variable_mercado-local
```

Tabla con **11 columnas** por activo. Solo se extraen las relevantes:

| Columna BVC      | Índice | Campo en BD | Ejemplo           |
|------------------|--------|-------------|-------------------|
| Nemotécnico      | 0      | `symbol`    | `ECOPETROL`       |
| Último precio    | 1      | `close`     | `2755`            |
| Volúmenes (COP)  | 3      | `volume`    | `119957390825`    |
| Precio apertura  | 6      | `open`      | `2740`            |
| Precio máximo    | 7      | `high`      | `2780`            |
| Precio mínimo    | 8      | `low`       | `2730`            |

La tabla muestra **un solo día a la vez** (~31 activos). Para construir el
histórico de 5 años se itera por cada día bursátil, cambiando la fecha
en el componente `react-date-picker`.

#### 4.1.2 Sub-fuente B — Mercado Global Colombiano (MGC)

```
URL: https://www.bvc.com.co/mercado-local-en-linea?tab=renta-variable_mercado-global-colombiano
```

Tabla con **7 columnas** — **sin Open, High ni Low**.

| Columna BVC      | Índice | Campo en BD |
|------------------|--------|-------------|
| Nemotécnico      | 0      | `symbol`    |
| Último precio    | 1      | `close`     |
| Volúmenes (COP)  | 3      | `volume`    |
| Emisor / Nombre  | 6      | `emisor`    |

> Como no hay O/H/L, se asigna `open = high = low = close` al guardar en la BD.

#### 4.1.3 Sub-fuente C — Índices BVC

```
URL: https://www.bvc.com.co/mercado-local-en-linea?tab=indices_accionarios
```

Extrae los valores de referencia de MSCI COLCAP, COLIR, COLTES y COLIBR.

### 4.2 Yahoo Finance

Yahoo Finance expone una **API JSON pública (v8)** que devuelve el histórico completo
de un activo en una sola petición HTTP. No requiere navegador.

```
URL: https://query2.finance.yahoo.com/v8/finance/chart/{SYMBOL}
     ?period1={UNIX_START}&period2={UNIX_END}&interval=1d&includeAdjustedClose=true
```

**Estructura de la respuesta JSON:**

```mermaid
graph LR
    R["chart.result[0]"]
    R --> TS["timestamp[ ]\nArray de fechas Unix"]
    R --> IND["indicators"]
    IND --> Q["quote[0]\nopen / high / low / close / volume"]
    IND --> ADJ["adjclose[0]\nadjclose — precio ajustado"]
```

> Se usa `adjclose` (precio ajustado por dividendos y splits) como valor de `close`,
> que es más preciso para análisis histórico comparativo.

### 4.3 Decisiones técnicas de extracción

| Decisión | Alternativas evaluadas | Resultado |
|----------|----------------------|-----------|
| Playwright para BVC | `fetch` directo → HTML vacío; Playwright con `blockResources: true` → SPA no carga | Playwright con `blockResources: false` ✅ |
| `fetch` nativo para Yahoo | Playwright → 10× más lento, innecesario | `fetch` nativo + API v8 JSON ✅ |
| `page.fill()` para fechas BVC | `page.type()` → no dispara eventos React | `page.fill()` dispara `onChange` ✅ |
| Atributo `title` de celdas BVC | `textContent` → incluye íconos ↑↓ y basura | `title` tiene el número limpio ✅ |

### 4.4 Scraping ético

| Principio | Implementación en el código |
|-----------|----------------------------|
| Pausa entre acciones | `await this.wait(2500)` mínimo entre requests |
| Identificación | `userAgent: 'ETL-Academico/1.0'` en `BaseScraper` |
| Solo URLs públicas | Sin autenticación ni login |
| Sin captcha bypass | Si aparece protección, el scraper falla limpiamente |
| Sin fines comerciales | Proyecto exclusivamente académico |

---

## 5. Arquitectura del Sistema

### 5.1 Principios de diseño aplicados

El sistema sigue los principios **SOLID**, particularmente:

- **S — Single Responsibility:** Cada clase tiene una sola responsabilidad
  (el scraper extrae, el repositorio persiste, el orquestador coordina).
- **D — Dependency Inversion:** Las dependencias se inyectan en el constructor
  en lugar de instanciarse internamente.

### 5.2 Componentes principales

| Componente | Archivo | Responsabilidad |
|------------|---------|-----------------|
| `BaseScraper` | `src/core/base.scraper.js` | Clase base: ciclo de vida del navegador, retry, wait |
| `BvcAccionesScraper` | `src/scrapers/bvc-acciones.scraper.js` | Extrae Mercado Local + MGC de BVC |
| `BvcIndicesScraper` | `src/scrapers/bvc-indices.scraper.js` | Extrae índices accionarios de BVC |
| `YahooEtfScraper` | `src/scrapers/yahoo-etf.scraper.js` | Extrae ETFs globales vía fetch |
| `ExtractionService` | `src/services/extraction.service.js` | Orquesta los tres scrapers |
| `StockRepository` | `src/db/stock-repository.js` | INSERT con deduplicación + log de fallos |
| `TradingCalendar` | `src/calendar/trading-calendar.js` | Días bursátiles COL y USA |
| `EtlOrchestrator` | `src/etl/etl-orchestrator.js` | Pipeline principal: fecha, rango, backfill |
| `EmailService` | `src/notifications/email.service.js` | Notificación de resumen por email |
| `startCronJob` | `src/jobs/cron.job.js` | Wrapper para node-cron |
| `app.js` | `app.js` | Punto de entrada CLI + composición raíz |

### 5.3 Diagrama de clases

```mermaid
classDiagram
    class BaseScraper {
        +config: Object
        +browser: Browser
        +page: Page
        +logger: ScraperLogger
        +start()
        +close()
        +goto(url)
        +wait(ms)
        +evaluate(fn)
        +exists(selector)
        +screenshot(path)
        #onAfterStart()
        #onBeforeClose()
        -_withRetry(fn)
    }

    class BvcAccionesScraper {
        +extraerPorFecha(fecha): Promise
        -_extraerLocal(fecha)
        -_extraerGlobal(fecha)
        -_seleccionarFecha(fecha)
        -_extraerTabla()
        -_extraerTablaGlobal()
    }

    class BvcIndicesScraper {
        +extraerPorFecha(fecha): Promise
        -_extraerTabla()
    }

    class YahooEtfScraper {
        +extraerSimbolo(symbol, desde, hasta): Promise
        +extraerPortafolio(desde, hasta): Promise
        -_buildUrl(symbol, desde, hasta)
        -_fetchConRetry(url, symbol)
        -_parsearRespuesta(symbol, json)
        -_formatear(raw)
    }

    class ExtractionService {
        +extraerBvcPorFecha(fecha): Promise
        +extraerEtfsPorRango(desde, hasta): Promise
        +extraerIndicesPorFecha(fecha): Promise
    }

    class StockRepository {
        +insertarRegistros(registros, source): Promise
        +existeFecha(symbol, fecha): Promise
        +contarRegistros(): Promise
    }

    class TradingCalendar {
        +esDiaBursatilColombia(fechaISO): boolean
        +esDiaBursatilUSA(fechaISO): boolean
        +generarDiasBursatiles(desde, hasta, mercado): string[]
    }

    class EtlOrchestrator {
        +ejecutarFecha(fechaISO): Promise
        +ejecutarRango(desde, hasta): Promise
        +ejecutarBackfill(): Promise
        +ejecutarBackfillParalelo(N, factory): Promise
        +ejecutarDiario(): Promise
    }

    class EmailService {
        +enviarResumenETL(resumen): Promise
    }

    BaseScraper <|-- BvcAccionesScraper
    BaseScraper <|-- BvcIndicesScraper
    BaseScraper <|-- YahooEtfScraper
    ExtractionService --> BvcAccionesScraper
    ExtractionService --> BvcIndicesScraper
    ExtractionService --> YahooEtfScraper
    EtlOrchestrator --> ExtractionService
    EtlOrchestrator --> StockRepository
    EtlOrchestrator --> TradingCalendar
    EtlOrchestrator --> EmailService
```

---

## 6. Diagramas de Ingeniería

### 6.1 Diagrama de casos de uso

```mermaid
graph TD
    subgraph Actores
        DEV["Desarrollador"]
        CRON["Scheduler (node-cron)"]
        CI["GitHub Actions (CI/CD)"]
    end

    subgraph Sistema ETL
        UC1["Ejecutar ETL para\nuna fecha específica"]
        UC2["Ejecutar ETL para\nun rango de fechas"]
        UC3["Ejecutar backfill\nhistórico completo"]
        UC4["Ejecutar backfill\nparalelo (N workers)"]
        UC5["Ejecutar ETL diario\nautomático"]
        UC6["Inicializar esquema\nde base de datos"]
        UC7["Consultar resumen\npor fuente"]
        UC8["Reintentar inserciones\nfallidas"]
        UC9["Construir y desplegar\nimagen Docker"]
    end

    DEV --> UC1
    DEV --> UC2
    DEV --> UC3
    DEV --> UC4
    DEV --> UC6
    DEV --> UC7
    DEV --> UC8
    CRON --> UC5
    CI --> UC9
```

**Descripción de cada caso de uso:**

| Caso de uso | Comando | Descripción |
|-------------|---------|-------------|
| ETL fecha única | `node app.js --fecha 2026/03/20` | Extrae, transforma y carga datos de un día específico |
| ETL rango | `node app.js --rango 2026/03/17 2026/03/21` | Procesa todos los días bursátiles en el rango |
| Backfill secuencial | `node app.js --backfill` | Carga histórica completa 2021-01-01 → ayer |
| Backfill paralelo | `node app.js --backfill-paralelo 5` | Mismo rango pero con N workers concurrentes |
| ETL diario | `npm start` → cron dispara | Ejecuta automáticamente cada día hábil a las 16:05 COT |
| Inicializar BD | `npm run db:init` | Crea (o recrea) la tabla `stock_data` |
| Reintentar fallos | `npm run db:replay-failed` | Lee `logs/failed-inserts.ndjson` y reintenta cada INSERT |
| Deploy | Push a `main` → GitHub Actions | Build Docker + SCP + `docker load` en VPS |

### 6.2 Diagrama de secuencia — Extracción BVC completa

```mermaid
sequenceDiagram
    actor DEV as Desarrollador
    participant APP as app.js
    participant ORC as EtlOrchestrator
    participant EXT as ExtractionService
    participant BVC_S as BvcAccionesScraper
    participant PW as Playwright/Chromium
    participant WEB as bvc.com.co
    participant REPO as StockRepository
    participant DB as PostgreSQL

    DEV->>APP: node app.js --fecha 2026/03/20
    APP->>ORC: ejecutarFecha('2026-03-20')
    ORC->>ORC: calendar.esDiaBursatilColombia('2026-03-20')
    ORC->>EXT: extraerBvcPorFecha('2026/03/20')
    EXT->>BVC_S: extraerPorFecha('2026/03/20')

    Note over BVC_S,WEB: Mercado Local (Contado)
    BVC_S->>PW: chromium.launch({ headless: true })
    BVC_S->>PW: goto(URL Mercado Local)
    PW->>WEB: GET ?tab=renta-variable_mercado-local
    WEB-->>PW: SPA React cargada
    BVC_S->>PW: wait(3000ms) — esperar renderizado
    BVC_S->>PW: page.fill(input[year], '2026')
    BVC_S->>PW: page.fill(input[month], '3')
    BVC_S->>PW: page.fill(input[day], '20')
    BVC_S->>PW: wait(2000ms) — esperar datos
    BVC_S->>PW: evaluate() — extraer DOM
    PW-->>BVC_S: raw[] — 31 filas OHLCV

    Note over BVC_S,WEB: Mercado Global Colombiano
    BVC_S->>PW: goto(URL Mercado Global)
    PW->>WEB: GET ?tab=renta-variable_mercado-global-colombiano
    BVC_S->>PW: wait + fill fecha + wait
    BVC_S->>PW: evaluate() — extraer DOM
    PW-->>BVC_S: raw[] — 22 filas (close+volume)
    BVC_S->>PW: close()

    BVC_S-->>EXT: { local: { formatted }, global: { formatted } }
    EXT-->>ORC: { local, global, errores }

    ORC->>REPO: insertarRegistros(local, 'bvc-local')
    REPO->>DB: INSERT ... ON CONFLICT DO NOTHING
    DB-->>REPO: +27 insertados, 4 duplicados
    ORC->>REPO: insertarRegistros(global, 'bvc-global')
    REPO->>DB: INSERT ... ON CONFLICT DO NOTHING
    DB-->>REPO: +22 insertados

    ORC-->>APP: resumen + email de notificación
```

### 6.3 Diagrama de secuencia — Extracción Yahoo Finance

```mermaid
sequenceDiagram
    participant ORC as EtlOrchestrator
    participant EXT as ExtractionService
    participant YF as YahooEtfScraper
    participant API as query2.finance.yahoo.com
    participant REPO as StockRepository
    participant DB as PostgreSQL

    ORC->>ORC: calendar.esDiaBursatilUSA('2026-03-20')
    ORC->>EXT: extraerEtfsPorFecha('2026-03-20')

    loop Para cada ETF: VOO, SPY, QQQ, IVV, EEM, GLD
        EXT->>YF: extraerSimbolo('VOO', desde, hasta)
        YF->>API: fetch(URL con period1/period2)
        API-->>YF: JSON { chart.result[0] }
        YF->>YF: _parsearRespuesta() — O(n)
        YF->>YF: _formatear() — filtrar NaN, deduplicar
        YF-->>EXT: { formatted: [...1309 registros] }
        YF->>YF: wait(2500ms) — pausa ética
    end

    EXT-->>ORC: { registros, source: 'yahoo-finance' }
    ORC->>REPO: insertarRegistros(registros, 'yahoo-finance')
    REPO->>DB: INSERT ... ON CONFLICT DO NOTHING
    DB-->>REPO: +7854 insertados
```

### 6.4 Pipeline ETL completo

```mermaid
flowchart TD
    CRON["node-cron\nLun-Vie 16:05 COT"]

    subgraph EXT["FASE 1 — EXTRACCIÓN"]
        BVC_L["BvcAccionesScraper\nMercado Local\nPlaywright + Chromium"]
        BVC_G["BvcAccionesScraper\nMercado Global\nmismo ciclo navegador"]
        BVC_I["BvcIndicesScraper\nÍndices BVC"]
        YF_S["YahooEtfScraper\nfetch nativo\n6 ETFs"]
    end

    subgraph TRANS["FASE 2 — TRANSFORMACIÓN O(n)"]
        P1["1. Parseo de fechas\n'2026/03/20' → '2026-03-20'"]
        P2["2. Limpieza de números\nreplace(/[^0-9.-]/g, '')"]
        P3["3. Filtrar NaN y ceros\nclose > 0 AND !isNaN"]
        P4["4. Deduplicar fechas\nSet de fechas vistas"]
        P5["5. Asignar source\n'bvc-local' | 'yahoo-finance' | ..."]
    end

    subgraph LOAD["FASE 3 — CARGA"]
        DB[("PostgreSQL\nstock_data\n63,893 registros")]
        DEDUP["ON CONFLICT\n(symbol, date, source)\nDO NOTHING"]
        FAIL["logs/failed-inserts.ndjson\nregistros fallidos"]
    end

    CRON --> BVC_L
    CRON --> BVC_G
    CRON --> BVC_I
    CRON --> YF_S
    BVC_L --> P1
    BVC_G --> P1
    BVC_I --> P1
    YF_S --> P1
    P1 --> P2 --> P3 --> P4 --> P5
    P5 --> DEDUP --> DB
    DEDUP -.->|fallo| FAIL
```

### 6.5 Diagrama de despliegue (Producción)

```mermaid
flowchart TB
    subgraph GITHUB["GitHub"]
        REPO_G["Repositorio\netl-financiero"]
        ACTIONS["GitHub Actions\nBuild & Deploy"]
    end

    subgraph VPS["VPS Hetzner (Ubuntu 24.04)"]
        subgraph DOCKER["Docker Engine"]
            APP_C["etl-financiero:latest\nNode.js 20 + Chromium"]
            PG_C["postgres:17\nstock_data"]
            PGA_C["pgadmin4:9.12\nUI administración"]
        end
        LOGS["logs/\nfailed-inserts.ndjson"]
        DATA["data/\nbackups"]
    end

    REPO_G -->|push main| ACTIONS
    ACTIONS -->|docker build + SCP + docker load| APP_C
    APP_C -->|DB_HOST: postgres| PG_C
    APP_C --> LOGS
    PG_C --> DATA
    PGA_C --> PG_C
```

---

## 7. Algoritmos y Análisis de Complejidad

Todos los algoritmos de limpieza del sistema tienen complejidad **$O(n)$** por símbolo,
donde $n$ es el número de registros históricos de ese activo.

### 7.1 Pipeline de limpieza aplicado

```mermaid
flowchart LR
    R["Datos crudos\nn registros"]
    A["1. Parseo fecha\nO(n)"]
    B["2. Limpieza núm.\nO(n)"]
    C["3. Filtrar NaN\nO(n)"]
    D["4. Anomalías\nO(n)"]
    E["5. Deduplicar\nO(n)"]
    F["Datos limpios"]

    R --> A --> B --> C --> D --> E --> F
```

### 7.2 Descripción detallada de cada algoritmo

#### Algoritmo 1 — Parseo de fechas

**Entrada:** String con formato `'YYYY/MM/DD'` o timestamp Unix.  
**Salida:** String ISO `'YYYY-MM-DD'`.  
**Complejidad:** $O(n)$ — una operación `replace` por registro.

```
Entrada: '2026/03/20'  →  Salida: '2026-03-20'
```

#### Algoritmo 2 — Limpieza de números

**Entrada:** String con separadores de miles y moneda (ej. `"119,957,390,825.00"`).  
**Salida:** Número flotante (`119957390825`).  
**Complejidad:** $O(n)$ — un `parseFloat(replace())` por campo × 5 campos OHLCV.

```
Entrada: "2,755.00"  →  Salida: 2755.00
Entrada: "-"         →  Salida: NaN (descartado)
```

#### Algoritmo 3 — Filtrado de NaN y valores inválidos

**Entrada:** Array de registros (algunos con `NaN` en campos numéricos).  
**Salida:** Array filtrado donde `close > 0` y `!isNaN(close)`.  
**Complejidad:** $O(n)$ — un pase con `Array.filter()`.

#### Algoritmo 4 — Eliminación de anomalías

**Entrada:** Registros donde potencialmente `high < low` o `open/close <= 0`.  
**Salida:** Registros donde la consistencia `high >= low` y precios positivos está garantizada.  
**Complejidad:** $O(n)$ — una comparación por registro.

#### Algoritmo 5 — Deduplicación por fecha

**Entrada:** Array de registros que puede contener fechas repetidas.  
**Salida:** Array sin duplicados de fecha por símbolo.  
**Complejidad:** $O(n)$ — inserción y búsqueda en `Set` es $O(1)$ amortizado.

**Implementación real** (de `src/scrapers/yahoo-etf.scraper.js` línea ~188):

```js
const fechasVistas = new Set()
// Dentro del bucle de timestamps:
const fechaISO = fromUnix(timestamps[i])
if (fechasVistas.has(fechaISO)) continue  // O(1) lookup
fechasVistas.add(fechaISO)                // O(1) inserción
```

### 7.3 Resumen de complejidad

| Algoritmo | Complejidad unitaria | Justificación |
|-----------|---------------------|---------------|
| Parseo de fechas | $O(n)$ | Un `String.replace()` por registro |
| Limpieza de números | $O(n)$ | `parseFloat(replace())` por campo |
| Filtrar NaN | $O(n)$ | Un pase con `Array.filter()` |
| Eliminar anomalías | $O(n)$ | Comparación `high >= low` por fila |
| Deduplicar (Set) | $O(n)$ | Inserción y lookup en `Set` $\rightarrow O(1)$ cada uno |
| **Pipeline completo** | $O(n)$ | Composición de 5 filtros lineales |

Para el dataset completo del proyecto:

$$O(\text{total}) = O(S \cdot n) = O(22 \times 1309) = O(28{,}798)$$

donde $S = 22$ activos y $n \approx 1{,}309$ días bursátiles por activo.

### 7.4 Algoritmo del calendario bursátil

La clase `TradingCalendar` genera la lista de días hábiles con la siguiente lógica:

```
generarDiasBursatiles(desde, hasta, mercado):
    dias = []
    cursor = parsear(desde)
    fin = parsear(hasta)

    while cursor <= fin:           // O(D) donde D = días calendario
        if no es fin de semana(cursor)
           AND no es festivo(cursor, mercado):   // O(1) lookup en Set
            dias.push(cursor)
        cursor = cursor + 1 día

    return dias
```

**Complejidad:** $O(D)$ donde $D$ = días calendario en el rango.  
La verificación de festivos es $O(1)$ porque los festivos están almacenados
en un `Set` (tabla hash) dentro de `holidays-co.js` y `holidays-us.js`.

### 7.5 Algoritmo de backfill paralelo

Para acelerar la carga histórica, el sistema divide los días bursátiles en $N$
particiones y asigna cada una a un worker independiente:

```
ejecutarBackfillParalelo(N):
    dias = calendar.generarDiasBursatiles('2021-01-01', ayer)  // O(D)
    particiones = dividirEnN(dias, N)                           // O(D)

    // Ejecutar N workers concurrentes
    await Promise.all(
        particiones.map((particion, i) =>
            procesarBatch(particion, workerFactory())           // O(D/N × n)
        )
    )
```

**Complejidad:** $O\left(\frac{D}{N} \times n\right)$ — el factor $N$ reduce
linealmente el tiempo total. Con 15 workers, el backfill completo
(~1,250 días × 4 fuentes) se completó en **32 minutos 42 segundos**.

### 7.6 Forward fill — para huecos < 5% (diseño)

$$P_t = P_{t-1} \quad \text{si } P_t = \text{NaN y } \frac{\text{huecos}}{n} < 0.05$$

**Complejidad:** $O(n)$ — un pase secuencial sobre la serie.

### 7.7 Interpolación lineal — para huecos del 5–20% (diseño)

$$P_t = P_a + (P_b - P_a) \cdot \frac{t - a}{b - a}$$

donde $a$ y $b$ son los índices de los valores conocidos antes y después del hueco.

**Complejidad:** $O(n)$ — un pase con dos punteros (técnica two-pointer).

---

## 8. Modelo de Datos

### 8.1 Tabla `stock_data`

```sql
CREATE TABLE IF NOT EXISTS stock_data (
    id          SERIAL       PRIMARY KEY,
    symbol      VARCHAR(20)  NOT NULL,
    date        DATE         NOT NULL,
    source      VARCHAR(30)  NOT NULL,
    open        NUMERIC(12,4),
    close       NUMERIC(12,4),
    high        NUMERIC(12,4),
    low         NUMERIC(12,4),
    volume      NUMERIC(20,2),
    inserted_at TIMESTAMPTZ  DEFAULT NOW(),

    UNIQUE (symbol, date, source)
);

CREATE INDEX IF NOT EXISTS idx_stock_data_source
ON stock_data (source);
```

> **Fuente:** `src/db/schema.js`

### 8.2 Diagrama entidad-relación

```mermaid
erDiagram
    STOCK_DATA {
        serial      id          PK
        varchar_20  symbol      "Nemotécnico del activo"
        date        date        "Fecha de negociación"
        varchar_30  source      "Fuente: bvc-local | bvc-global | yahoo-finance | bvc-indices"
        numeric     open        "Precio de apertura"
        numeric     close       "Precio de cierre"
        numeric     high        "Precio máximo del día"
        numeric     low         "Precio mínimo del día"
        numeric     volume      "Volumen negociado"
        timestamptz inserted_at "Timestamp de inserción (auditoría)"
    }
```

### 8.3 Descripción de cada columna

| Columna       | Tipo            | Restricción         | Descripción |
|---------------|-----------------|---------------------|-------------|
| `id`          | `SERIAL`        | `PRIMARY KEY`       | Identificador autoincremental |
| `symbol`      | `VARCHAR(20)`   | `NOT NULL`          | Nemotécnico del activo (ej. `ECOPETROL`, `VOO`) |
| `date`        | `DATE`          | `NOT NULL`          | Fecha de negociación (formato ISO) |
| `source`      | `VARCHAR(30)`   | `NOT NULL`          | Fuente de extracción que originó el registro |
| `open`        | `NUMERIC(12,4)` | —                   | Precio de apertura |
| `close`       | `NUMERIC(12,4)` | —                   | Precio de cierre |
| `high`        | `NUMERIC(12,4)` | —                   | Precio máximo del día |
| `low`         | `NUMERIC(12,4)` | —                   | Precio mínimo del día |
| `volume`      | `NUMERIC(20,2)` | —                   | Volumen (en COP para BVC, en unidades para Yahoo) |
| `inserted_at` | `TIMESTAMPTZ`   | `DEFAULT NOW()`     | Timestamp real de cuándo se insertó (auditoría) |

### 8.4 Restricción de unicidad

```sql
UNIQUE (symbol, date, source)
```

Esta restricción garantiza que **no puede existir más de un registro** para la misma
combinación de activo + fecha + fuente. Combinada con `ON CONFLICT DO NOTHING`,
hace que el pipeline sea **idempotente**: ejecutarlo dos veces produce el mismo resultado.

### 8.5 Valores válidos de `source`

| Valor            | Fuente                                | Datos obtenidos    |
|------------------|---------------------------------------|--------------------|
| `bvc-local`      | BVC Mercado Local (Contado)           | OHLCV completo     |
| `bvc-global`     | BVC Mercado Global Colombiano         | Close + Volume     |
| `yahoo-finance`  | Yahoo Finance API v8                  | OHLCV + AdjClose   |
| `bvc-indices`    | BVC Índices Accionarios               | Valor del índice   |

---

## 9. Ejemplos de Código Real

### 9.1 Composición raíz — Inyección de dependencias

> **Archivo:** `app.js` (líneas 18–60)

El punto de entrada del sistema instancia todas las dependencias y las conecta
siguiendo el principio de **Dependency Inversion**:

```js
// ── Dependencias ──
import { TradingCalendar } from './src/calendar/index.js'
import { StockRepository } from './src/db/index.js'
import { EmailService } from './src/notifications/index.js'
import { ExtractionService } from './src/services/index.js'
import { EtlOrchestrator } from './src/etl/index.js'

// ── Scrapers ──
import { BvcAccionesScraper } from './src/scrapers/bvc-acciones.scraper.js'
import { BvcIndicesScraper } from './src/scrapers/bvc-indices.scraper.js'
import { YahooEtfScraper } from './src/scrapers/yahoo-etf.scraper.js'

// Composición raíz — instanciar todas las dependencias
const tradingCalendar = new TradingCalendar()
const stockRepository = new StockRepository()
const emailService = new EmailService({ host: env.MAIL_HOST, /* ... */ })

const extractionService = new ExtractionService({
  bvcAccionesScraper: new BvcAccionesScraper({ headless: env.HEADLESS }),
  bvcIndicesScraper:  new BvcIndicesScraper({ headless: env.HEADLESS }),
  yahooEtfScraper:    new YahooEtfScraper(),
})

const orchestrator = new EtlOrchestrator({
  extractionService, stockRepository, tradingCalendar, emailService,
})
```

### 9.2 Extracción BVC — Navegación con Playwright

> **Archivo:** `src/scrapers/bvc-acciones.scraper.js` (líneas 86–130)

```js
async extraerPorFecha(fecha) {
  await this.start()              // Lanza Chromium
  try {
    const local  = await this._extraerLocal(fecha)
    const global = await this._extraerGlobal(fecha)
    return { local, global }
  } finally {
    await this.close()            // Cierra el navegador siempre
  }
}

async _extraerLocal(fecha) {
  await this.goto(BVC_LOCAL_URL, { waitUntil: 'domcontentloaded' })
  await this.wait(ESPERA_RENDER_MS)      // Esperar renderizado SPA
  await this._seleccionarFecha(fecha)    // Llenar inputs react-date-picker
  await this.wait(ESPERA_ACTUALIZACION_MS)

  const raw = await this._extraerTabla() // evaluate() sobre el DOM
  const fechaISO = fecha.replace(/\//g, '-')

  // Transformación O(n): filtrar y mapear
  const formatted = raw
    .filter((r) => r.symbol && r.symbol.length > 0)
    .map((r) => ({
      symbol: r.symbol, date: fechaISO,
      open: r.open, high: r.high, low: r.low, close: r.close, volume: r.volume,
    }))
    .filter((r) => !isNaN(r.close) && r.close > 0)

  return { raw, formatted }
}
```

### 9.3 Extracción Yahoo Finance — fetch nativo sin navegador

> **Archivo:** `src/scrapers/yahoo-etf.scraper.js` (líneas 88–140)

```js
async extraerSimbolo(symbol, desde = PERIODO.desde, hasta = PERIODO.hasta) {
  const url = this._buildUrl(symbol, desde, hasta)
  const data = await this._fetchConRetry(url, symbol) // fetch con 3 reintentos

  if (!data) return { raw: [], formatted: [] }

  const raw       = this._parsearRespuesta(symbol, data)  // O(n)
  const formatted = this._formatear(raw)                   // O(n)
  return { raw, formatted }
}

_buildUrl(symbol, desde, hasta) {
  const p1 = toUnix(desde)
  const p2 = toUnix(hasta) + 86400  // +1 día para incluir el último
  return `${YAHOO_API_BASE}/${symbol}?period1=${p1}&period2=${p2}&interval=1d`
}
```

### 9.4 Inserción idempotente con log de fallos

> **Archivo:** `src/db/stock-repository.js` (líneas 60–95)

```js
const INSERT_QUERY = `
  INSERT INTO stock_data (symbol, date, source, open, close, high, low, volume)
  VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
  ON CONFLICT (symbol, date, source) DO NOTHING
`

async insertarRegistros(registros, source) {
  let insertados = 0, omitidos = 0, fallidos = 0

  for (const r of registros) {
    try {
      const result = await pool.query(INSERT_QUERY, [
        r.symbol, r.date, source, r.open, r.close, r.high, r.low, r.volume,
      ])
      if (result.rowCount > 0) insertados++
      else omitidos++   // ON CONFLICT → duplicado
    } catch (err) {
      fallidos++
      escribirFallido(r, source, err.message)  // Persiste en NDJSON
    }
  }
  return { insertados, omitidos, fallidos }
}
```

> **Nota:** Los registros fallidos se guardan en `logs/failed-inserts.ndjson`
> para reintentarlos con `npm run db:replay-failed` sin re-hacer scraping.

### 9.5 Scheduler automático con node-cron

> **Archivo:** `src/jobs/cron.job.js`

```js
import cron from 'node-cron'

export function startCronJob(orchestrator) {
  const schedule = env.CRON_SCHEDULE  // '5 16 * * 1-5'

  cron.schedule(schedule, async () => {
    logger.info('Cron disparado — ejecutando ETL diario…')
    await orchestrator.ejecutarDiario()
  })

  logger.info('Tarea cron registrada. Esperando próxima ejecución…')
}
```

La expresión `5 16 * * 1-5` significa: **minuto 5, hora 16, de lunes a viernes**.
Esto es después del cierre del mercado colombiano (4:00 PM hora Colombia).

---

## 10. Resultados Obtenidos

### 10.1 Estadísticas de la base de datos

| Métrica | Valor |
|---------|-------|
| **Total de registros** | 63,893 |
| **Símbolos únicos** | 206 |
| **Fechas únicas** | 1,344 |
| **Fuentes** | 4 |
| **Período cubierto** | 2021-01-04 → 2026-03-20 |

### 10.2 Registros por fuente

| Fuente | Registros | % del total |
|--------|-----------|-------------|
| `bvc-local` | 37,375 | 58.5% |
| `bvc-global` | 13,268 | 20.8% |
| `yahoo-finance` | 7,854 | 12.3% |
| `bvc-indices` | 5,396 | 8.4% |

```mermaid
pie title Registros por fuente (63,893 total)
    "BVC Local (37,375)" : 37375
    "BVC Global (13,268)" : 13268
    "Yahoo Finance (7,854)" : 7854
    "BVC Índices (5,396)" : 5396
```

### 10.3 Resultados verificados — ETFs Yahoo Finance

| ETF | Registros | Close ene 2021 | Close mar 2026 |
|-----|-----------|----------------|----------------|
| VOO | 1,309 | $315.57 | $597.94 |
| SPY | 1,309 | $343.32 | $648.57 |
| QQQ | 1,309 | $300.16 | $582.06 |
| IVV | 1,309 | $343.81 | $651.30 |
| EEM | 1,309 | $46.27 | $55.64 |
| GLD | 1,309 | $182.33 | $413.38 |

### 10.4 Rendimiento del backfill paralelo

| Métrica | Valor |
|---------|-------|
| Workers paralelos | 15 |
| Tiempo total | 32 min 42 seg |
| Registros procesados | 56,114 (primera ejecución) |
| Registros recuperados | 7,779 (segunda ejecución) |
| Tasa de inserción | ~33 registros/segundo |

---

## 11. Stack Tecnológico y Despliegue

### 11.1 Tecnologías utilizadas

| Tecnología | Versión | Uso en el proyecto |
|------------|---------|-------------------|
| Node.js | v20+ | Runtime principal (ES Modules) |
| Playwright | ^1.58 | Automatización de Chromium para BVC |
| PostgreSQL | 17 | Base de datos relacional |
| `pg` | ^8.20 | Driver de conexión (Pool) |
| `node-cron` | ^3.0 | Scheduler de tareas programadas |
| `nodemailer` | latest | Notificaciones email (Gmail SMTP) |
| `dotenv` | ^17 | Variables de entorno |
| Docker | latest | Containerización para producción |
| GitHub Actions | — | CI/CD: build + deploy a VPS |

### 11.2 Despliegue en producción

El sistema corre dentro de contenedores Docker en una VPS (Hetzner, Ubuntu 24.04):

- **`etl-financiero:latest`** — Imagen multi-stage con Node.js 20, Chromium headless
  y usuario no-root (`etl`, uid 1001).
- **`postgres:17`** — Base de datos con volumen persistente.
- **`pgadmin4:9.12`** — Interfaz de administración.

El despliegue es automático: un push a `main` dispara GitHub Actions, que construye
la imagen Docker, la exporta como `.tar`, la sube a la VPS vía SCP y la carga
con `docker load`.

### 11.3 Modos de ejecución disponibles

| Comando | Descripción |
|---------|-------------|
| `npm start` | Inicia el scheduler (cron Lun-Vie 16:05 COT) |
| `node app.js --now` | Ejecuta ETL del día hábil anterior |
| `node app.js --fecha 2026/03/20` | ETL para una fecha específica |
| `node app.js --rango 2026/03/17 2026/03/21` | ETL para un rango de fechas |
| `node app.js --backfill` | Carga histórica desde 2021-01-01 |
| `node app.js --backfill-paralelo 5` | Backfill con N workers concurrentes |
| `npm run db:init` | Crea (o recrea) la tabla en PostgreSQL |
| `npm run db:replay-failed` | Reintenta inserciones fallidas |

---

## 12. Estructura del Repositorio

```
etl-financiero/
├── app.js                         ← Punto de entrada + composición raíz
├── Dockerfile                     ← Imagen Docker multi-stage (3 etapas)
├── docker-compose.yml             ← Servicios: app + postgres + pgadmin + redis
├── package.json                   ← Dependencias, scripts npm
│
├── .github/
│   ├── copilot-instructions.md    ← Instrucciones globales del proyecto para IA
│   ├── instructions/
│   │   ├── database.instructions.md   ← Reglas para código de BD
│   │   └── scraping.instructions.md   ← Reglas para código de scraping
│   └── workflows/
│       └── deploy.yml             ← CI/CD: Build → SCP → docker load
│
├── docs/
│   ├── 01-proyecto/               ← Contexto académico
│   │   ├── requerimiento-1-etl.md
│   │   ├── portafolio-activos.md
│   │   └── glosario.md
│   ├── 02-datos/                  ← Fuentes de datos
│   │   └── fuentes-datos.md
│   ├── 03-ingenieria/             ← Diseño técnico
│   │   ├── arquitectura.md
│   │   ├── despliegue-ci-cd.md
│   │   └── plan-desarrollo.md
│   ├── backup-restore.md
│   └── informe-final.md           ← Este documento
│
├── scripts/
│   ├── migrate-volume-numeric.js  ← Migración BIGINT → NUMERIC(20,2)
│   ├── replay-failed-inserts.js   ← Reintentar inserciones fallidas
│   ├── test-bvc-acciones.js
│   ├── test-yahoo-etf.js
│   ├── test-calendar.js
│   └── test-email.js
│
└── src/
    ├── config/env.config.js       ← Variables de entorno centralizadas
    ├── core/base.scraper.js       ← Clase base Playwright (retry, wait, hooks)
    ├── db/
    │   ├── connection.js          ← Pool de PostgreSQL
    │   ├── schema.js              ← CREATE TABLE stock_data
    │   └── stock-repository.js    ← Inserción idempotente + log de fallos
    ├── calendar/
    │   ├── holidays-co.js         ← Festivos Colombia 2021-2026 (Ley 51/1983)
    │   ├── holidays-us.js         ← Festivos NYSE 2021-2026
    │   └── trading-calendar.js    ← Clase TradingCalendar
    ├── scrapers/
    │   ├── bvc-acciones.scraper.js  ← Mercado Local + MGC
    │   ├── bvc-indices.scraper.js   ← Índices accionarios
    │   └── yahoo-etf.scraper.js     ← ETFs globales (fetch nativo)
    ├── services/
    │   └── extraction.service.js  ← Orquesta los 3 scrapers
    ├── etl/
    │   └── etl-orchestrator.js    ← Pipeline principal
    ├── notifications/
    │   └── email.service.js       ← Resumen HTML por email
    ├── jobs/cron.job.js           ← Wrapper para node-cron
    ├── errors/index.js            ← Errores personalizados
    └── utils/logger.js            ← Logger con colores ANSI y timestamps
```

---

## 13. Prompts de IA Utilizados

A lo largo del desarrollo de este proyecto se empleó **GitHub Copilot** (modelo Claude)
como asistente de programación. A continuación se documentan los prompts más relevantes
y cómo se integraron en el flujo de trabajo.

### 13.1 Archivos de instrucciones para IA en el repositorio

El repositorio contiene archivos de configuración en `.github/` que proporcionan
contexto al asistente de IA sobre las convenciones y reglas del proyecto:

| Archivo | Propósito |
|---------|-----------|
| `.github/copilot-instructions.md` | Instrucciones globales: contexto del proyecto, stack tecnológico, fuentes de datos, estructura de carpetas, reglas de estilo y restricciones académicas. Este archivo se carga automáticamente en cada conversación con Copilot. |
| `.github/instructions/database.instructions.md` | Reglas específicas para código de base de datos: usar siempre el pool exportado, queries parametrizadas con `$1, $2`, `ON CONFLICT DO NOTHING`, valores válidos de `source`. Se activa cuando se editan archivos en `src/db/**`. |
| `.github/instructions/scraping.instructions.md` | Reglas específicas para scrapers: extender siempre `BaseScraper`, usar `page.fill()` en vez de `page.type()` para inputs React, esperar mínimo 2500ms entre acciones, hooks disponibles. Se activa cuando se editan archivos en `src/scrapers/**`. |

Estos archivos permiten que el asistente de IA entienda las convenciones del proyecto
sin necesidad de repetirlas en cada consulta, y actúan como **documentación viva**
que se aplica automáticamente según el contexto del archivo que se está editando.

### 13.2 Prompts representativos utilizados

#### Prompt 1 — Diseño inicial de la arquitectura ETL

> *«Construye un sistema ETL completamente automatizado que descargue 5+ años de datos
> OHLCV diarios de 22 activos desde BVC y Yahoo Finance, los limpie y los guarde en
> PostgreSQL. Debe ejecutarse con node-cron después del cierre del mercado colombiano.»*

**Resultado:** Estructura de carpetas, clases principales (`BaseScraper`, `EtlOrchestrator`),
esquema de base de datos y flujo de composición raíz en `app.js`.

#### Prompt 2 — Scraper BVC con react-date-picker

> *«La BVC es una SPA React. El selector de fecha usa react-date-picker con inputs
> name="year"/"month"/"day". Necesito extraer la tabla de Mercado Local y Mercado Global
> en un solo ciclo de navegador.»*

**Resultado:** Clase `BvcAccionesScraper` con `page.fill()` para los inputs de fecha,
doble navegación (Local + Global), transformación incluida.

#### Prompt 3 — Backfill paralelo con workers

> *«Necesito un modo backfill paralelo con N workers para cargar 5 años de datos BVC.
> Cada worker debe tener su propia instancia de navegador Playwright.»*

**Resultado:** Método `ejecutarBackfillParalelo(N, factory)` en `EtlOrchestrator`,
que divide los días en N particiones y ejecuta Promise.all con factory de scrapers.

#### Prompt 4 — Dockerfile multi-stage

> *«Crear un Dockerfile que funcione en Linux y Windows, sin usuario root,
> con Chromium headless, multi-stage build.»*

**Resultado:** Dockerfile de 3 etapas (system-deps → npm-install → final),
usuario `etl` (uid 1001), `PLAYWRIGHT_BROWSERS_PATH` controlado.

#### Prompt 5 — Pipeline CI/CD

> *«Crear un workflow de GitHub Actions que compile la imagen Docker, la exporte como
> .tar y la suba a mi VPS vía SCP.»*

**Resultado:** `.github/workflows/deploy.yml` con build, save, SCP y docker load;
tags `latest` (main) y `quality` (quality).

#### Prompt 6 — Migración de tipo de columna

> *«BVC reporta volúmenes con decimales (ej. 124628697.1) pero la columna es BIGINT.
> Necesito migrar a NUMERIC sin perder datos.»*

**Resultado:** Script `scripts/migrate-volume-numeric.js` con transacción,
verificación antes/después, sin pérdida de datos.

### 13.3 Reflexión sobre el uso de IA

La IA se utilizó como **herramienta de aceleración**, no como reemplazo del
entendimiento del problema. Cada decisión arquitectónica, cada algoritmo y cada
diagrama fue diseñado comprendiendo su propósito y justificación.
Los archivos de instrucciones en `.github/` son un ejemplo de cómo se puede
documentar el conocimiento del dominio de forma que sea útil tanto para
desarrolladores humanos como para asistentes de IA.

---

## 14. Conclusiones

1. **El sistema ETL cumple con el Requerimiento 1:** Se implementó un pipeline
   automatizado que extrae, transforma y carga datos OHLCV de 22 activos
   con más de 5 años de historia, almacenados en una tabla unificada
   de PostgreSQL con 63,893 registros verificados.

2. **Todos los algoritmos de limpieza son lineales ($O(n)$):** El pipeline de
   transformación aplica 5 filtros sucesivos, cada uno con complejidad $O(n)$,
   resultando en un pipeline total $O(S \cdot n)$ donde $S$ = activos y $n$ = días.

3. **La arquitectura sigue principios SOLID:** Las dependencias se inyectan
   en los constructores, cada clase tiene una sola responsabilidad, y los scrapers
   concretos extienden una clase base reutilizable (`BaseScraper`).

4. **El calendario bursátil fue un desafío resuelto:** La desalineación entre
   festivos colombianos (Ley 51 de 1983) y estadounidenses se maneja con
   la clase `TradingCalendar` que permite generar correctamente las listas
   de días hábiles para cada mercado.

5. **El pipeline es idempotente y resiliente:** La restricción
   `UNIQUE (symbol, date, source)` combinada con `ON CONFLICT DO NOTHING`
   garantiza que ejecutar el ETL múltiples veces no produce duplicados.
   Los fallos se registran en NDJSON para reintento posterior sin re-scraping.

6. **El despliegue es automatizado:** El push a la rama `main` dispara
   GitHub Actions, que construye la imagen Docker y la despliega en la VPS
   sin intervención manual.

---

## 15. Referencias

1. **Bolsa de Valores de Colombia (BVC).** Portal Mercado Local en Línea.
   https://www.bvc.com.co/mercado-local-en-linea

2. **Yahoo Finance API v8.** Endpoint de datos históricos.
   https://query2.finance.yahoo.com/v8/finance/chart/

3. **Playwright.** Biblioteca de automatización de navegadores (Microsoft).
   https://playwright.dev/

4. **PostgreSQL 17 Documentation.** ON CONFLICT clause.
   https://www.postgresql.org/docs/17/sql-insert.html

5. **node-cron.** Programador de tareas POSIX para Node.js.
   https://github.com/node-cron/node-cron

6. **Ley 51 de 1983.** Régimen de festivos en Colombia.
   Diario Oficial de Colombia.

7. **NYSE/NASDAQ Holiday Calendar.**
   https://www.nyse.com/markets/hours-calendars

---

> *Documento de entrega académica — Análisis de Algoritmos, Universidad del Quindío (UQVirtual), Marzo 2026.*
