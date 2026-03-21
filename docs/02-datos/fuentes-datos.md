# Fuentes de Datos — BVC y Yahoo Finance

> Guía detallada de cómo acceder, navegar y extraer datos de cada fuente.

---

## Fuente 1: Bolsa de Valores de Colombia (BVC)

### URL base
```
https://www.bvc.com.co/mercado-local-en-linea
```

### Descripción
Portal público de la BVC que muestra en tiempo real (con 15 minutos de retraso) los datos de mercado de todos los instrumentos negociados en Colombia.

### Secciones relevantes para el proyecto

```mermaid
graph TD
    ROOT["bvc.com.co/mercado-local-en-linea"]
    
    ROOT --> IND["?tab=indices_accionarios\nÍndices Accionarios"]
    ROOT --> RV["?tab=renta_variable\nRenta Variable"]
    ROOT --> RF["?tab=renta_fija\nRenta Fija"]
    ROOT --> DER["?tab=derivados\nDerivados"]

    IND --> IND1["Sub-tab: Accionarios\nMSCI COLCAP, COLSC, COLIR, COLEQTY"]
    IND --> IND2["Sub-tab: Renta fija\nCOLTES, COLTES UVR, etc."]
    IND --> IND3["Sub-tab: Mercado monetario\nCOLIBR"]

    RV --> RV1["Sub-tab: Mercado local\nAcciones colombianas OHLCV"]
    RV --> RV2["Sub-tab: MGC\nMercado Global Colombiano"]

    RF --> RF1["Sub-tab: Deuda pública segmento público\nTES del Gobierno Nacional"]
```

### Sección principal para scraping: Renta Variable > Mercado Local

**URL con parámetros:**
```
https://www.bvc.com.co/mercado-local-en-linea?tab=renta_variable
```

**Datos disponibles en la tabla:**

| Columna BVC | Campo en BD | Tipo |
|---|---|---|
| Nemotécnico | `symbol` | string |
| Último precio | `close` | number |
| Precio apertura | `open` | number |
| Precio máximo | `high` | number |
| Precio mínimo | `low` | number |
| Volúmenes | `volume` | number (bigint) |
| Fecha (selector) | `date` | date |

**Filtros disponibles en la UI:**
- **Tipo de operación:** Contado / Repo / TTV → usar **Contado** siempre
- **Fecha:** Selector dropdown con fechas históricas

> ⚠️ **Importante:** La tabla de la BVC solo muestra un día a la vez. Para obtener 5 años de datos, se debe iterar por cada día bursátil cambiando el selector de fecha. Esto puede requerir paginación o iteración de fechas.

### Estrategia de scraping para histórico en BVC

```mermaid
flowchart TD
    START["Inicio: generar lista\nde días bursátiles\n2021-01-01 → hoy"]
    
    FOR["Para cada fecha\nen la lista"]
    
    CHECK["¿Ya existe en BD?\n(SELECT COUNT)"]
    
    SKIP["Saltar fecha\n(ya está cargada)"]
    
    OPEN["Abrir BVC\nen esa fecha"]
    
    WAIT["Esperar tabla\n(waitForSelector)"]
    
    SELECT["Cambiar selector\nde fecha en UI"]
    
    EXTRACT["Extraer todas\nlas filas de la tabla"]
    
    SAVE["Guardar en BD"]
    
    DELAY["await wait(2500)\nscraping ético"]
    
    DONE["¿Última fecha?\nFin del proceso"]
    
    START --> FOR
    FOR --> CHECK
    CHECK -->|"Sí"| SKIP --> DELAY
    CHECK -->|"No"| OPEN --> WAIT --> SELECT --> EXTRACT --> SAVE --> DELAY
    DELAY --> DONE
    DONE -->|"No"| FOR
    DONE -->|"Sí"| END["✅ Histórico BVC cargado"]
```

**Complejidad:** $O(D \cdot N)$ donde:
- $D$ = días bursátiles en el período (≈1.320 para 5 años)
- $N$ = número de activos por día (varía, ≈50-100 en la tabla completa)

---

## Fuente 2: Yahoo Finance

### URL base para histórico
```
https://finance.yahoo.com/quote/{SYMBOL}/history/
```

**Ejemplo para VOO:**
```
https://finance.yahoo.com/quote/VOO/history/
```

### Ventajas vs. BVC
| Aspecto | BVC | Yahoo Finance |
|---|---|---|
| Cobertura mercado colombiano | ✅ Completo | ⚠️ Parcial (solo ADRs) |  
| ETFs americanos | ❌ No disponible | ✅ Completo |
| Datos históricos (varios años) | ⚠️ Un día a la vez | ✅ CSV descargable directamente |
| Estructura de tabla | Tabla HTML dinámica | Tabla HTML + botón descarga CSV |
| Requiere JavaScript | ✅ Sí | ✅ Sí |

### Datos disponibles en Yahoo Finance

**URL del histórico con parámetros de rango:**
```
https://finance.yahoo.com/quote/VOO/history/?period1=1609459200&period2=1742515200
```
(fechas en timestamp Unix: 2021-01-01 → 2026-03-20)

| Columna Yahoo Finance | Campo en BD | Nota |
|---|---|---|
| Date | `date` | Formato `MMM DD, YYYY` → convertir a ISO |
| Open | `open` | Precio ajustado por dividendos |
| High | `high` | Precio máximo |
| Low | `low` | Precio mínimo |
| Close* | `close` | Precio de cierre ajustado |
| Volume | `volume` | Volumen en acciones |

> `Close*` en Yahoo Finance es el precio ajustado por dividendos y splits (más preciso para análisis histórico).

### Estrategia alternativa: CSV directo

Yahoo Finance permite descargar un CSV con todo el histórico. Se puede obtener via `fetch` con la URL correcta:

```
https://query1.finance.yahoo.com/v7/finance/download/{SYMBOL}?period1={UNIX_START}&period2={UNIX_END}&interval=1d&events=history
```

**Ejemplo para VOO (5 años):**
```
https://query1.finance.yahoo.com/v7/finance/download/VOO?period1=1609459200&period2=1742515200&interval=1d&events=history
```

> ⚠️ **Nota:** Yahoo Finance puede requerir cookies o headers específicos. Si el endpoint cambia, el fallback es scraping de la tabla HTML.

---

## Comparación de formatos y normalización

### Conversión de fechas

| Fuente | Formato original | Formato ISO (BD) |
|---|---|---|
| BVC | `2026/03/20` | `2026-03-20` |
| Yahoo Finance tabla | `Mar 20, 2026` | `2026-03-20` |
| Yahoo Finance CSV | `2026-03-20` | `2026-03-20` ✅ ya OK |

**Código de normalización:**
```javascript
// BVC: "2026/03/20" → "2026-03-20"
const fecha = rawDate.replace(/\//g, '-')

// Yahoo: "Mar 20, 2026" → "2026-03-20"
const fecha = new Date('Mar 20, 2026').toISOString().split('T')[0]
```

### Conversión de números

| Fuente | Formato original | Conversión |
|---|---|---|
| BVC | `2,755.00` | `parseFloat("2,755.00".replace(/,/g, ''))` → `2755.00` |
| BVC volumen | `119,957,390,825.00` | `parseInt(...replace(/,/g, ''))` |
| Yahoo Finance | `371.12` | `parseFloat(...)` → ya OK |

---

## Calendarios bursátiles

### Festivos Colombia 2024-2026 (BVC cierra)

La BVC sigue el calendario de festivos colombianos establecidos por la Ley 51 de 1983 y la Ley 270 de 1996 (festivos "trasladables" al lunes siguiente).

**Festivos fijos:** 1 enero, 1 mayo, 20 julio, 7 agosto, 8 diciembre, 25 diciembre

**Festivos trasladables (siguiente lunes):** Reyes, San José, Ascensión, Corpus Christi, Sagrado Corazón, San Pedro y San Pablo, Asunción, Día de la Raza, Independencia Cartagena, Inmaculada Concepción, Todos los Santos.

### Festivos EE.UU. 2024-2026 (NYSE cierra)

New Year's Day, MLK Day, Presidents' Day, Good Friday, Memorial Day, Juneteenth, Independence Day, Labor Day, Thanksgiving, Christmas Day.

### Impacto en el dataset

```mermaid
flowchart LR
    subgraph "Semana del 13 al 17 enero 2025"
        direction TB
        COL["BVC Colombia\n13 Lun: CERRADO festivo\n14 Mar: ✅\n15 Mié: ✅\n16 Jue: ✅\n17 Vie: ✅"]
        USA["NYSE EE.UU.\n13 Lun: CERRADO MLK Day\n14 Mar: ✅\n15 Mié: ✅\n16 Jue: ✅\n17 Vie: ✅"]
    end
    
    RESULT["Resultado en BD\n13/01: NULL para todos\n14-17/01: datos completos"]
    
    COL --> RESULT
    USA --> RESULT
```

> En este ejemplo, el 13 de enero de 2025 ambos mercados coinciden en estar cerrados. Pero muchos otros festivos son distintos y crean `NULL` solo para una de las fuentes.
