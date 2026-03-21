# Informe Final — Sistema ETL de Datos Financieros Históricos

> **Materia:** Análisis de Algoritmos  
> **Universidad:** Universidad del Quindío (UQVirtual)  
> **Requerimiento:** 1 — Automatización del proceso de Extracción, Transformación y Carga (ETL)

---

## Autores

| # | Nombre | Rol |
|---|---|---|
| 1 | **Andres Felipe Villarraga Arango** | Desarrollador principal |
| 2 | Nombre 2 | Integrante |
| 3 | Nombre 3 | Integrante |

---

## 1. Descripción del Proyecto

El proyecto construye un sistema **ETL (Extract, Transform, Load)** completamente automatizado
para recolectar, limpiar y almacenar datos históricos de precios financieros (OHLCV:
Open, High, Low, Close, Volume) de un portafolio de 22 activos durante un período de
5+ años (2021-01-01 hasta la fecha actual).

### Objetivo del sistema en una sola oración

> Descargar automáticamente precios diarios de acciones colombianas y ETFs globales,
> limpiarlos con algoritmos formales y guardarlos en PostgreSQL para su análisis matemático.

### Flujo general del sistema

```mermaid
flowchart LR
    BVC["🌐 BVC\nbvc.com.co\nAcciones colombianas"]
    YF["🌐 Yahoo Finance\nfinance.yahoo.com\nETFs globales"]

    E["📥 EXTRACCIÓN\nPlaywright scraper\n+ fetch nativo"]
    T["🔧 TRANSFORMACIÓN\nLimpieza y normalización\nO(n) por símbolo"]
    L["💾 CARGA\nPostgreSQL\nstock_data"]
    CRON["⏰ SCHEDULER\nnode-cron\nLun-Vie 16:05 COT"]

    BVC --> E
    YF --> E
    E --> T
    T --> L
    CRON -->|"dispara cada día"| E
```

---

## 2. Portafolio de Activos (22 activos)

### 2.1 Acciones del Mercado Local — BVC (12 activos)

Fuente: **BVC Mercado Local (Contado)**

| # | Símbolo | Empresa | Sector |
|---|---|---|---|
| 1 | `ECOPETROL` | Ecopetrol S.A. | Energía / Petróleo |
| 2 | `ISA` | Interconexión Eléctrica S.A. | Energía / Transmisión |
| 3 | `GEB` | Grupo de Energía de Bogotá | Energía / Gas |
| 4 | `PFCIBEST` | Cementos Argos (Preferencial) | Construcción |
| 5 | `CIBEST` | Cementos Argos (Ordinaria) | Construcción |
| 6 | `PROMIGAS` | Promigas S.A. | Energía / Gas natural |
| 7 | `CELSIA` | Celsia S.A. E.S.P. | Energía / Eléctrica |
| 8 | `CORFICOLCF` | Corficolombiana | Financiero |
| 9 | `PFGRUPSURA` | Grupo Sura (Preferencial) | Financiero / Holding |
| 10 | `GRUPOSURA` | Grupo Sura (Ordinaria) | Financiero / Holding |
| 11 | `NUTRESA` | Grupo Nutresa | Consumo / Alimentos |
| 12 | `BOGOTA` | Banco de Bogotá | Financiero / Banca |

### 2.2 ETFs Globales — Yahoo Finance (6 activos)

Fuente: **Yahoo Finance API v8**

| # | Símbolo | Nombre | Índice replicado |
|---|---|---|---|
| 13 | `VOO` | Vanguard S&P 500 ETF | S&P 500 |
| 14 | `SPY` | SPDR S&P 500 ETF Trust | S&P 500 |
| 15 | `QQQ` | Invesco QQQ Trust | NASDAQ-100 |
| 16 | `IVV` | iShares Core S&P 500 ETF | S&P 500 |
| 17 | `EEM` | iShares MSCI Emerging Markets ETF | MSCI Emerging |
| 18 | `GLD` | SPDR Gold Shares | Precio del oro |

### 2.3 Índices BVC — Referencia (4 activos)

| # | Símbolo | Nombre completo | Tipo |
|---|---|---|---|
| 19 | `MSCI COLCAP` | MSCI Colombia Cap | Renta variable |
| 20 | `COLIR` | Colombia Índice de Renta variable | Renta variable |
| 21 | `COLTES` | Colombia TES Index | Renta fija |
| 22 | `COLIBR` | Colombia IBR Index | Mercado monetario |

---

## 3. Fuentes de Datos

### 3.1 Bolsa de Valores de Colombia (BVC)

La BVC es una **SPA (Single Page Application)** construida en React, alojada en
`bvc.com.co`. Por ser una aplicación que carga su contenido dinámicamente con JavaScript,
se requiere un navegador real automatizado (Playwright + Chromium) para poder extraer
los datos.

#### Sub-fuente A — Mercado Local (Contado)

```
URL: https://www.bvc.com.co/mercado-local-en-linea?tab=renta-variable_mercado-local
```

La tabla muestra **un solo día a la vez** (~31 activos). Para construir el histórico
de 5 años es necesario iterar por cada día bursátil cambiando el selector de fecha.

**Columnas extraídas (de 11 disponibles):**

| Columna | Índice | Campo en BD |
|---|---|---|
| Nemotécnico | 0 | `symbol` |
| Último precio | 1 | `close` |
| Volúmenes | 3 | `volume` |
| Precio apertura | 6 | `open` |
| Precio máximo | 7 | `high` |
| Precio mínimo | 8 | `low` |

**Resultado verificado (2026-03-20):** 31 acciones extraídas, OHLCV completo en COP.

#### Sub-fuente B — Mercado Global Colombiano (MGC)

```
URL: https://www.bvc.com.co/mercado-local-en-linea?tab=renta-variable_mercado-global-colombiano
```

Lista ETFs y acciones internacionales cotizadas en pesos colombianos (COP).
La tabla tiene **solo 7 columnas** — **sin Open, High ni Low**.

**Columnas extraídas:**

| Columna | Índice | Campo en BD |
|---|---|---|
| Nemotécnico | 0 | `symbol` |
| Último precio | 1 | `close` |
| Volúmenes | 3 | `volume` |
| Emisor / Nombre | 6 | `emisor` (raw) |

> Como no hay O/H/L, se asigna `open = high = low = close` al guardar en `stock_data`.

**Resultado verificado (2026-03-20):** 22 activos extraídos (de 49 en tabla, los demás sin precio ese día).

#### Diagrama de navegación BVC — dos tabs en un ciclo

```mermaid
sequenceDiagram
    participant S as BvcAccionesScraper
    participant B as Chromium (Playwright)
    participant BVC as bvc.com.co

    S->>B: start() — lanzar navegador
    S->>B: goto(URL Mercado Local)
    B->>BVC: GET ?tab=renta-variable_mercado-local
    BVC-->>B: SPA cargada
    S->>B: wait(6000ms) — esperar renderizado
    S->>B: page.fill(input[year/month/day], fecha)
    B->>BVC: React actualiza la tabla
    S->>B: wait(4000ms) — esperar datos nuevos
    S->>B: evaluate() — extraer tabla DOM
    B-->>S: raw[] — 31 filas

    S->>B: goto(URL Mercado Global)
    BVC-->>B: SPA actualiza tab MGC
    S->>B: wait(6000ms)
    S->>B: page.fill(inputs de fecha)
    S->>B: wait(4000ms)
    S->>B: evaluate() — extraer tabla MGC
    B-->>S: raw[] — 22 filas

    S->>B: close()
```

### 3.2 Yahoo Finance

Yahoo Finance expone una **API JSON pública (v8)** que devuelve el histórico completo
de un activo en una sola petición. No requiere navegador: se usa `fetch` nativo de Node.js.

```
URL: https://query2.finance.yahoo.com/v8/finance/chart/{SYMBOL}
     ?period1={UNIX_START}&period2={UNIX_END}&interval=1d&includeAdjustedClose=true
```

**Estructura de la respuesta JSON:**

```mermaid
graph LR
    R["chart.result[0]"]
    R --> TS["timestamp[]\nArray de fechas Unix"]
    R --> IND["indicators"]
    IND --> Q["quote[0]\nopen / high / low / close / volume"]
    IND --> ADJ["adjclose[0]\nadjclose — precio ajustado"]
```

> Se usa `adjclose` (precio ajustado por dividendos y splits) como valor de `close`,
> que es el más preciso para análisis histórico comparativo.

**Resultado verificado (6 ETFs, período 2021-01-04 → 2026-03-20):**

| ETF | Registros | Close ene 2021 | Close mar 2026 |
|---|---|---|---|
| VOO | 1309 | $315.57 | $597.94 |
| SPY | 1309 | $343.32 | $648.57 |
| QQQ | 1309 | $300.16 | $582.06 |
| IVV | 1309 | $343.81 | $651.30 |
| EEM | 1309 | $46.27 | $55.64 |
| GLD | 1309 | $182.33 | $413.38 |

---

## 4. Decisiones Técnicas y Reglas de Scraping

### 4.1 Por qué Playwright para BVC (y no fetch)

| Alternativa | Resultado | Razón |
|---|---|---|
| `fetch` directo | ❌ Falla | BVC devuelve HTML vacío sin JS ejecutado |
| Playwright `blockResources: true` | ❌ Falla | La SPA React no carga sin su bundle JS |
| Playwright `blockResources: false` | ✅ Funciona | La app React carga completa |

**Decisión:** Playwright con `blockResources: false` y tiempo de espera de 6 segundos
para el renderizado inicial.

### 4.2 Por qué fetch para Yahoo Finance (y no Playwright)

| Alternativa | Ventaja |
|---|---|
| `fetch` nativo + API v8 JSON | Sin navegador, respuesta en < 1 segundo, no requiere cookies |
| Playwright scraping de tabla HTML | 10× más lento, frágil ante cambios de UI |

**Decisión:** `fetch` nativo con la API `query2.finance.yahoo.com/v8/finance/chart`.

### 4.3 Selección de fecha en BVC — react-date-picker

BVC usa `react-date-picker` con inputs separados (`name="year"`, `name="month"`, `name="day"`).
Los eventos React no se disparan con `page.type()`:

```
❌ page.type('input[name="year"]', '2026')   → no actualiza el estado React
✅ page.fill('input[name="year"]', '2026')   → dispara onInput/onChange correctamente
```

Luego se hace clic fuera para confirmar: `page.click('body', { position: {x:10, y:10} })`.

### 4.4 Extracción de valores de celda — atributo `title`

Las celdas de la tabla BVC contienen un `<div title="valor_limpio">` interno.
Se prioriza ese atributo sobre `textContent` porque:
- `textContent` puede incluir HTML de íconos de variación (flechas ↑↓)
- El `title` ya tiene el número limpio, ej. `"2,755.00"` vs `" ↑ 2.755"`
- La columna de variación % genera `[object Object]` en el title (se omite)

### 4.5 Parseo de números

Todos los valores numéricos de BVC se parsean con `parseFloat` después de eliminar
separadores de miles y moneda:

```js
const toFloat = (txt) => {
  if (!txt || txt === '-') return NaN
  return parseFloat(txt.replace(/[^0-9.\-]/g, ''))
}
```

> `"119,957,390,825.00"` → `119957390825`  
> `"2,755"` → `2755`  
> `"3.8"` → `3.8` ✓ decimales preservados

### 4.6 Principios de scraping ético aplicados

| Principio | Implementación |
|---|---|
| Pausa entre acciones | `await this.wait(2500)` mínimo entre requests |
| Identificación académica | `userAgent: 'ETL-Academico/1.0'` en BaseScraper |
| Sin autenticación | Solo URLs públicas sin login |
| Sin captcha bypass | Si aparece protección, el scraper falla limpiamente |
| Idempotencia en BD | `ON CONFLICT (symbol, date) DO NOTHING` |

---

## 5. Arquitectura del Sistema

### 5.1 Diagrama de clases principal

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
    }

    class BvcAccionesScraper {
        +extraerPorFecha(fecha) Promise
        -_extraerLocal(fecha)
        -_extraerGlobal(fecha)
        -_seleccionarFecha(fecha)
        -_extraerTabla()
        -_extraerTablaGlobal()
        +filtrarPortafolio(datos)$
    }

    class YahooEtfScraper {
        +extraerSimbolo(symbol, desde, hasta) Promise
        +extraerPortafolio(desde, hasta) Promise
        -_buildUrl(symbol, desde, hasta)
        -_fetchConRetry(url, symbol)
        -_parsearRespuesta(symbol, json)
        -_formatear(raw)
        +wait(ms)
    }

    BaseScraper <|-- BvcAccionesScraper
    BaseScraper <|-- YahooEtfScraper
```

### 5.2 Esquema de la base de datos

```mermaid
erDiagram
    STOCK_DATA {
        serial   id        PK
        varchar  symbol
        date     date
        numeric  open
        numeric  high
        numeric  low
        numeric  close
        bigint   volume
        timestamp created_at
    }
```

Restricción: `UNIQUE (symbol, date)` — garantiza un solo registro por activo por día.

### 5.3 Pipeline ETL completo

```mermaid
flowchart TD
    CRON["⏰ node-cron\nLun-Vie 16:05 COT"]

    subgraph EXT["FASE 1 — EXTRACCIÓN"]
        BVC_S["BvcAccionesScraper\nPlaywright + Chromium"]
        YF_S["YahooEtfScraper\nfetch nativo"]
    end

    subgraph TRANS["FASE 2 — TRANSFORMACIÓN O(n)"]
        P1["Parseo de fechas\nISO YYYY-MM-DD"]
        P2["Limpieza de números\nreplace(/[^0-9.-]/g)"]
        P3["Filtrar NaN y ceros\nclose > 0"]
        P4["Deduplicar fechas\nSet de fechas vistas"]
        P5["Redondear decimales\ntoFixed(4) para USD"]
    end

    subgraph LOAD["FASE 3 — CARGA"]
        DB[("PostgreSQL\nstock_data")]
        DEDUP["ON CONFLICT\n(symbol, date)\nDO NOTHING"]
    end

    CRON --> BVC_S
    CRON --> YF_S
    BVC_S --> P1
    YF_S  --> P1
    P1 --> P2 --> P3 --> P4 --> P5
    P5 --> DEDUP --> DB
```

---

## 6. Algoritmos de Limpieza de Datos

Todos los algoritmos de limpieza tienen complejidad **O(n)** por símbolo,
donde $n$ es el número de registros históricos.

### 6.1 Pipeline de limpieza aplicado

```mermaid
flowchart LR
    R["Datos crudos\nn registros"]
    A["1. Parseo fecha\nreplace '/' → '-'"]
    B["2. Limpieza núm.\nreplace separadores"]
    C["3. Filtrar NaN\nclose > 0"]
    D["4. Anomalías\nhigh >= low"]
    E["5. Deduplicar\nSet fechas"]
    F["Datos limpios\nlistos para BD"]

    R --> A --> B --> C --> D --> E --> F
```

### 6.2 Justificación de complejidad

| Algoritmo | Complejidad | Descripción |
|---|---|---|
| Parseo de fechas | $O(n)$ | Una transformación de string por registro |
| Limpieza de números | $O(n)$ | `replace` sobre el string de cada campo |
| Filtrar NaN | $O(n)$ | Un pase con `Array.filter()` |
| Eliminar anomalías | $O(n)$ | Comparación `high >= low` por fila |
| Deduplicar fechas | $O(n)$ | Inserción y lookup en `Set` → $O(1)$ cada uno |
| Pipeline completo | $O(n)$ | Composición de filtros lineales |

Para el dataset completo de 22 activos × 1.309 días:
$$O(\text{total}) = O(S \cdot n) = O(22 \times 1309) = O(28.798)$$

### 6.3 Forward fill (pendiente — Fase 2)

Para huecos menores al 5% de la serie:

$$P_t = P_{t-1} \quad \text{si } P_t = \text{NaN y } \frac{\text{huecos}}{n} < 0.05$$

Complejidad: $O(n)$ — un pase secuencial sobre la serie.

### 6.4 Interpolación lineal (pendiente — Fase 2)

Para huecos entre 5% y 20% de la serie:

$$P_t = P_a + (P_b - P_a) \cdot \frac{t - a}{b - a}$$

donde $a$ y $b$ son los índices de los valores conocidos antes y después del hueco.

Complejidad: $O(n)$ — un pase con dos punteros.

---

## 7. Resultados Obtenidos

### Estado actual del sistema

| Componente | Estado | Evidencia |
|---|---|---|
| BVC Mercado Local scraper | ✅ Funcional | 31 acciones/día, OHLCV completo |
| BVC Mercado Global (MGC) | ✅ Funcional | 22 activos/día, close+volume |
| Yahoo Finance ETF scraper | ✅ Funcional | 6 ETFs × 1.309 días = 7.854 registros |
| BVC Índices scraper | ✅ Funcional | MSCI COLCAP, COLSC, COLIR, COLEQTY |
| PostgreSQL schema | ✅ Definido | Tabla `stock_data` con UNIQUE constraint |
| Cron job automático | ⬜ Pendiente | Integrar scrapers en `cron.job.js` |
| Carga histórica 5 años | ⬜ Pendiente | Iteración de fechas BVC |
| Algoritmos forward fill | ⬜ Pendiente | Fase 2 |

### Cobertura de activos verificada (2026-03-20)

```mermaid
pie title Activos con datos verificados
    "BVC Mercado Local (11/12)" : 11
    "Yahoo Finance ETFs (6/6)" : 6
    "BVC MGC extras" : 22
    "Pendientes" : 5
```

---

## 8. Stack Tecnológico

| Tecnología | Versión | Uso |
|---|---|---|
| Node.js | v24+ | Runtime principal |
| Playwright | latest | Automatización de Chrome para BVC |
| PostgreSQL | 15+ | Almacenamiento de datos históricos |
| `pg` (node-postgres) | latest | Driver de conexión a PostgreSQL |
| `node-cron` | latest | Scheduler automático |
| `dotenv` | 17+ | Variables de entorno |
| ES Modules | — | `import`/`export` nativo en todos los archivos |

---

*Documento en construcción — se actualiza a medida que avanza el proyecto.*
