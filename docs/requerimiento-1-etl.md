# Requerimiento 1 — ETL Financiero Automatizado

> Extracción, Transformación y Carga de datos históricos de ≥20 activos con al menos 5 años de historia.

---

## ¿Qué pide el requerimiento? (versión simple)

Imagina que tienes que construir un robot que:
1. **Entra a internet** y descarga los precios históricos de 20+ acciones/ETFs
2. **Revisa los datos** y corrige o elimina los que estén rotos o faltantes
3. **Guarda todo** en una base de datos organizada
4. **Lo hace solo**, todos los días, sin que nadie tenga que estar pendiente

Ese robot es nuestro **sistema ETL**.

---

## Requisitos concretos

| Requisito | Detalle | Estado |
|---|---|---|
| Activos mínimos | 20 activos (acciones colombianas + ETFs globales) | ⬜ Pendiente |
| Histórico mínimo | 5 años de datos diarios (≈1.250 registros por activo) | ⬜ Pendiente |
| Datos mínimos por fila | Fecha, Open, High, Low, Close, Volume | ⬜ Pendiente |
| Dataset unificado | Un solo archivo/tabla con todos los activos y fechas | ⬜ Pendiente |
| Manejo de calendarios | Manejar festivos colombianos y americanos distintos | ⬜ Pendiente |
| Limpieza de datos | Detectar y tratar valores faltantes y anomalías | ⬜ Pendiente |
| Automatización | Pipeline corriendo en cron sin intervención manual | ⬜ Pendiente |
| Justificación algorítmica | Explicar la complejidad de cada algoritmo de limpieza | ⬜ Pendiente |

---

## Arquitectura del pipeline ETL

```mermaid
flowchart TD
    subgraph FUENTES["🌐 Fuentes de Datos"]
        BVC["BVC\nbvc.com.co\n(Acciones colombianas)"]
        YF["Yahoo Finance\nfinance.yahoo.com\n(ETFs globales)"]
    end

    subgraph EXTRACT["📥 FASE 1: EXTRACCIÓN"]
        SC1["BVCScraper\nPlaywright + Chromium"]
        SC2["YahooFinanceScraper\nPlaywright o fetch"]
    end

    subgraph TRANSFORM["🔧 FASE 2: TRANSFORMACIÓN"]
        T1["Parseo de fechas\nformato ISO YYYY-MM-DD"]
        T2["Limpieza de números\nreplace comas/puntos"]
        T3["Detección de nulos\ny anomalías"]
        T4["Alineación de\ncalendarios bursátiles"]
        T5["Forward fill /\ninterpolación"]
    end

    subgraph LOAD["💾 FASE 3: CARGA"]
        DB[("PostgreSQL\nstock_data")]
        DEDUP["ON CONFLICT\nDO NOTHING\n(deduplicación)"]
    end

    CRON["⏰ node-cron\nEjecución diaria\n0 19 * * 1-5"]

    BVC --> SC1
    YF --> SC2
    SC1 --> T1
    SC2 --> T1
    T1 --> T2 --> T3 --> T4 --> T5
    T5 --> DEDUP --> DB
    CRON -->|"dispara"| SC1
    CRON -->|"dispara"| SC2
```

---

## Detalle de cada fase

### Fase 1: Extracción (Extract)

**¿Qué hace?** Va a las páginas web y copia los datos de las tablas.

**¿Cómo funciona internamente?**

```mermaid
sequenceDiagram
    participant CRON as ⏰ Cron Job
    participant SCRAPER as 🤖 Scraper<br/>(Playwright)
    participant WEB as 🌐 Sitio Web
    participant PARSER as 🔍 Parser

    CRON->>SCRAPER: ejecutar para símbolo 'ECOPETROL'
    SCRAPER->>WEB: abrir navegador headless
    SCRAPER->>WEB: navegar a URL del activo
    WEB-->>SCRAPER: HTML dinámico cargado (esperar 2000ms)
    SCRAPER->>WEB: waitForSelector('table tbody')
    WEB-->>SCRAPER: tabla visible en el DOM
    SCRAPER->>PARSER: evaluate() → extraer filas del DOM
    PARSER-->>SCRAPER: [{date, open, high, low, close, volume}, ...]
    SCRAPER-->>CRON: datos crudos (raw data)
```

**Complejidad:** $O(P \cdot R)$ donde:
- $P$ = número de páginas a paginar (historial de 5 años puede tener muchas)
- $R$ = filas por página

---

### Fase 2: Transformación (Transform)

**¿Qué hace?** Limpia, corrige y organiza los datos para que sean consistentes.

#### 2.1 Problemas comunes y cómo se tratan

```mermaid
flowchart TD
    RAW["Datos crudos del scraper"]
    
    RAW --> P1{"¿Fecha tiene\nformato correcto?"}
    P1 -->|No| FIX1["Parsear fecha\na ISO YYYY-MM-DD"]
    P1 -->|Sí| P2

    FIX1 --> P2{"¿Números tienen\ncomas como separador?"}
    P2 -->|Sí| FIX2["replace(/,/g, '')\nluego parseFloat()"]
    P2 -->|No| P3

    FIX2 --> P3{"¿Hay valores\nNaN o null?"}
    P3 -->|Sí| STRAT{"¿Estrategia\nde limpieza?"}
    P3 -->|No| P4

    STRAT -->|"< 5% faltantes"| FF["Forward fill\nvalor anterior válido"]
    STRAT -->|"5-20% faltantes"| INT["Interpolación lineal"]
    STRAT -->|"> 20% faltantes"| DROP["Eliminar fila\n(demasiado incompleta)"]
    
    FF --> P4
    INT --> P4
    DROP --> SKIP["Omitir registro"]

    P4{"¿Precio negativo\no cero?"}
    P4 -->|Sí| DROP2["Eliminar fila\n(anomalía)"]
    P4 -->|No| CLEAN["✅ Dato limpio\nlisto para cargar"]
```

#### 2.2 Algoritmos de limpieza explicados

##### Forward Fill (Relleno hacia adelante)
**Para un niño:** "Si no sé el precio del día X, uso el precio del día X-1".

**Técnico:**
```javascript
// O(n) — recorre la serie una vez
function forwardFill(series) {
  let lastValid = null
  return series.map(row => {
    if (row.close !== null && !isNaN(row.close)) {
      lastValid = row.close
    } else if (lastValid !== null) {
      row.close = lastValid  // usar el último precio válido
    }
    return row
  })
}
```
**Complejidad:** $O(n)$ — lineal en el número de registros.

**Justificación:** Para activos líquidos, el precio del día anterior es la mejor estimación para un día sin datos (festivo o error de reporte).

##### Interpolación Lineal
**Para un niño:** "Si no sé el precio del miércoles, pero sé el del martes ($100) y el del jueves ($110), el miércoles probablemente fue $105 — exactamente en el medio."

**Técnico:**
$$P_t = P_{t-1} + \frac{P_{t+1} - P_{t-1}}{2}$$

Para múltiples días faltantes consecutivos entre $P_a$ (inicio) y $P_b$ (fin), con $k$ pasos:

$$P_{a+i} = P_a + i \cdot \frac{P_b - P_a}{k}, \quad i = 1, 2, \ldots, k-1$$

**Complejidad:** $O(n)$ — lineal.

**Justificación:** Cuando el hueco tiene un contexto claro (mercado cerrado por festivo), la interpolación preserva la tendencia sin introducir ruido.

##### Eliminación de anomalías
**Criterios para eliminar una fila:**
- `open`, `close`, `high`, o `low` ≤ 0  
- `volume` < 0
- `high` < `low` (el máximo no puede ser menor que el mínimo)
- `close` está a más de 3 desviaciones estándar de la media (outlier estadístico)

#### 2.3 Alineación de calendarios bursátiles

**El problema:**

```mermaid
gantt
    title Comparación de días bursátiles - Ejemplo marzo 2026
    dateFormat  YYYY-MM-DD
    axisFormat  %d/%m

    section Colombia (BVC)
    Lunes        :a1, 2026-03-16, 1d
    Martes       :a2, 2026-03-17, 1d
    Miércoles    :a3, 2026-03-18, 1d
    Jueves       :a4, 2026-03-19, 1d
    Viernes      :a5, 2026-03-20, 1d

    section EE.UU. (NYSE)
    Lunes        :b1, 2026-03-16, 1d
    Martes       :b2, 2026-03-17, 1d
    Miércoles    :b3, 2026-03-18, 1d
    Jueves       :b4, 2026-03-19, 1d
    Viernes      :b5, 2026-03-20, 1d
```

**La solución — unión de fechas con relleno:**

```mermaid
flowchart LR
    S1["Serie ECOPETROL\n(Colombia)\n2021-01-01 → 2026-03-20"]
    S2["Serie VOO\n(EE.UU.)\n2021-01-01 → 2026-03-20"]
    
    UNION["Unir todas las fechas\n(FULL OUTER JOIN por fecha)"]
    FILL["Rellenar fechas faltantes\ncon forward fill o NULL"]
    DATASET["Dataset unificado\nfecha | ECOPETROL | VOO | ..."]
    
    S1 --> UNION
    S2 --> UNION
    UNION --> FILL --> DATASET
```

**Estrategia:** En la base de datos, cada fila tiene `(symbol, date)`, por lo que una fecha existente para un símbolo y ausente para otro simplemente no tiene fila, no es un error. El análisis posterior decide cómo manejar esto.

---

### Fase 3: Carga (Load)

**¿Qué hace?** Guarda los datos limpios en PostgreSQL de forma eficiente y sin duplicados.

**Diagrama ER de la tabla principal:**

```mermaid
erDiagram
    stock_data {
        SERIAL id PK "Clave primaria autogenerada"
        VARCHAR_20 symbol "Nemotécnico: ECOPETROL, VOO, etc."
        DATE date "Fecha bursátil YYYY-MM-DD"
        NUMERIC_12_4 open "Precio de apertura"
        NUMERIC_12_4 close "Precio de cierre"
        NUMERIC_12_4 high "Precio máximo del día"
        NUMERIC_12_4 low "Precio mínimo del día"
        BIGINT volume "Volumen negociado"
        TIMESTAMPTZ created_at "Fecha de inserción en BD"
    }
```

**Restricciones:**
- `UNIQUE(symbol, date)` → no puede haber dos filas con el mismo símbolo y fecha
- En la inserción: `ON CONFLICT (symbol, date) DO NOTHING` → idempotente

**Complejidad de la carga:**
- Insertar $n$ filas para $m$ símbolos: $O(n \cdot m)$
- Con índice `UNIQUE` en `(symbol, date)`: la verificación de duplicados es $O(\log n)$ por inserción
- Total: $O(n \cdot m \cdot \log n)$

---

## Portafolio de activos (20+ requeridos)

Ver [portafolio-activos.md](./portafolio-activos.md) para la lista completa.

Resumen:

| Categoría | Cantidad | Fuente |
|---|---|---|
| Acciones BVC (mercado local) | 12 | bvc.com.co + Yahoo Finance |
| ETFs globales (S&P 500 y otros) | 6 | Yahoo Finance |
| Índices BVC | 4 | bvc.com.co |
| **Total** | **22** | Múltiples fuentes |

---

## Estimación de volumen de datos

Con 22 activos y 5 años de historia:
- Días bursátiles por año: ≈252 (Colombia) / ≈252 (EE.UU.)
- Total por activo: ≈1.260 registros
- Total general: ≈1.260 × 22 = **≈27.720 registros**
- Tamaño estimado en base de datos: ≈5 MB

---

## Preguntas frecuentes (FAQ)

**¿Por qué Playwright y no una API como Alpha Vantage?**  
Por restricción académica del proyecto: la extracción debe ser manual y explícita, sin librerías financieras de alto nivel. Playwright simula un usuario real navegando.

**¿Qué pasa si el sitio web de la BVC cambia su estructura HTML?**  
Los selectores del scraper fallarán con `SelectorNotFoundError`. Se debe revisar el DOM actualizado del sitio y actualizar los selectores en `src/scrapers/`.

**¿Necesito VPN para acceder a la BVC desde el extranjero?**  
No, bvc.com.co es un sitio público sin restricciones geográficas.

**¿Qué pasa si hoy es festivo y el cron se ejecuta?**  
El scraper encontrará que no hay datos nuevos para ese día. El pipeline retorna vacío y registra un warning en el logger. No es un error.
