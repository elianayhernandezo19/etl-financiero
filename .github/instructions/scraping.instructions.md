---
description: "Usar cuando se escriba o modifique código de scraping con Playwright, se agreguen selectores, se navegue a URLs financieras o se procesen datos extraídos de tablas HTML."
applyTo: "src/scrapers/**"
---

# Guías de Scraping con Playwright

## Regla Principal

**Todo scraper del proyecto DEBE extender `BaseScraper`** (`src/core/base.scraper.js`).
Nunca instanciar `chromium` o `Browser` directamente en un scraper concreto.

```js
import { BaseScraper } from '../core/index.js'

export class MiScraper extends BaseScraper {
  constructor() {
    super({ headless: true, blockResources: false })
  }

  async extraerPorFecha(fecha) {
    await this.start()
    try {
      await this.goto('https://...')
      await this.wait(6000)  // esperar renderizado SPA
      await this._seleccionarFecha(fecha)
      return await this._extraerTabla()
    } finally {
      await this.close()
    }
  }
}
```

## Métodos Disponibles en BaseScraper

| Método | Descripción |
|---|---|
| `this.goto(url)` | Navega con retry automático |
| `this.waitForSelector(sel)` | Espera el selector con retry |
| `this.wait(ms)` | Espera cortés (mínimo 2000 ms) |
| `this.evaluate(fn, ...args)` | Ejecuta función en el contexto del browser |
| `this.getText(sel)` | Extrae textContent |
| `this.getAttribute(sel, attr)` | Extrae un atributo HTML |
| `this.click(sel)` | Clic con retry |
| `this.exists(sel)` | Comprueba si existe un selector |
| `this.screenshot(path)` | Captura de pantalla para depuración |
| `this.page.fill(sel, val)` | Rellena un input (necesario para react inputs) |

## Hooks Disponibles (override)

```js
async onAfterStart()  { /* se llama luego de start() */ }
async onBeforeClose() { /* se llama antes de close() */ }
```

## Principios de Scraping Ético

1. Siempre llamar `await this.wait(2000)` entre acciones relevantes
2. `headless: true` en producción — solo `false` para depuración visual
3. El `userAgent` está fijado en `BaseScraper` como herramienta académica
4. Solo acceder a URLs públicas sin autenticación
5. El bloqueo de recursos (`blockResources`) — **desactivar para SPAs** que necesitan su bundle JS

---

## BVC: Sitio React SPA — Patrones Verificados

### `blockResources: false` obligatorio para BVC

BVC es una SPA React. Si `blockResources: true`, la app no carga.

```js
super({ headless: true, blockResources: false, defaultTimeout: 30000 })
```

### Selección de fecha con react-date-picker

BVC usa `react-date-picker` (NO `<select>` dropdowns). Los inputs tienen `name="year"`, `name="month"`, `name="day"`.

**Patrón correcto — usar `page.fill()`, NUNCA `page.type()`:**

```js
async _seleccionarFecha(fecha) {
  const [anio, mes, dia] = fecha.split('/')      // 'YYYY/MM/DD'

  await this.page.fill('input[name="year"]',  anio)
  await this.page.fill('input[name="month"]', String(parseInt(mes)))  // sin cero inicial
  await this.page.fill('input[name="day"]',   String(parseInt(dia)))  // sin cero inicial

  // Confirmar con clic fuera del campo
  await this.page.click('body', { position: { x: 10, y: 10 } })
  await this.wait(2000)
}
```

> ⚠️ `page.type()` no dispara los eventos sintéticos de React. Siempre usar `page.fill()`.

### Esperas necesarias para BVC (SPA con carga lenta)

```js
await this.goto(url, { waitUntil: 'networkidle' })
await this.wait(6000)   // renderizado inicial de la SPA
// ... seleccionar fecha ...
await this.wait(4000)   // esperar que la tabla se actualice con los nuevos datos
```

### Extracción de celdas — patrón `getCellValue` con `div[title]`

Las celdas de las tablas BVC contienen un `<div title="valor_limpio">` interno
con el valor sin formato HTML. Usarlo en lugar de `textContent`:

```js
const getCellValue = (td) => {
  if (!td) return ''
  const div = td.querySelector('div[title]')
  if (div) {
    const title = div.getAttribute('title')
    // Ignorar "[object Object]" que BVC pone en la columna Variación %
    if (title && title !== '[object Object]') return title.trim()
  }
  return (td.innerText ?? td.textContent ?? '').trim()
}
```

### Parseo de números — `toFloat` para todos los valores

BVC formatea los números con separadores de miles y decimales:
- Precios: `"2,755"` → `2755`
- Volúmenes: `"119,957,390,825.00"` → `119957390825`
- Precios con decimales: `"3.8"` → `3.8`

```js
const toFloat = (txt) => {
  if (!txt || txt === '-') return NaN
  return parseFloat(txt.replace(/[^0-9.\-]/g, ''))
}
```

> ⚠️ Nunca usar `parseInt` para valores de BVC — pierde los decimales.  
> ⚠️ Nunca usar `Math.round()` sobre volúmenes numéricos — puede haber decimales reales.

### Tabla única vs. mejor tabla (cuando hay varias en el DOM)

Si la página puede tener más de una tabla, tomar la que tenga más filas:

```js
const tablas = Array.from(document.querySelectorAll(sel))
const tabla = tablas.reduce(
  (mejor, t) =>
    t.querySelectorAll('tr').length > mejor.querySelectorAll('tr').length ? t : mejor,
  tablas[0] ?? document.createElement('table')
)
```

---

## Columnas BVC — Mapeo Fijo

### Mercado Local (Contado) — 11 columnas

| Col | Campo | Usar |
|---|---|---|
| 0 | Nemotécnico | `symbol` |
| 1 | Último precio | `close` → `toFloat` |
| 2 | Variación % | skip (contiene `[object Object]`) |
| 3 | Volúmenes | `volume` → `toFloat` |
| 4 | Cantidad | skip |
| 5 | Variación absoluta | skip |
| 6 | Precio apertura | `open` → `toFloat` |
| 7 | Precio máximo | `high` → `toFloat` |
| 8 | Precio mínimo | `low` → `toFloat` |
| 9 | Precio promedio | skip |
| 10 | Emisor | skip |

### Mercado Global Colombiano (MGC) — 7 columnas

| Col | Campo | Usar |
|---|---|---|
| 0 | Nemotécnico | `symbol` |
| 1 | Último precio | `close` → `toFloat` |
| 2 | Variación % | skip |
| 3 | Volúmenes | `volume` → `toFloat` |
| 4 | Cantidad | skip |
| 5 | Variación absoluta | skip |
| 6 | Emisor / Nombre | `emisor` |

> MGC no tiene Open/High/Low → asignar `open = high = low = close` al formatear.

---

## Extracción de Tablas HTML (patrón general)

```js
const rows = await this.evaluate(() =>
  Array.from(document.querySelectorAll('table tbody tr')).map((tr) => {
    const tds = tr.querySelectorAll('td')
    const toFloat = (txt) => {
      if (!txt || txt === '-') return NaN
      return parseFloat(txt.replace(/[^0-9.\-]/g, ''))
    }
    return {
      open:   toFloat(tds[1]?.textContent),
      close:  toFloat(tds[4]?.textContent),
      volume: toFloat(tds[6]?.textContent),
    }
  }).filter((r) => !isNaN(r.close))
)
```

- Usar `replace(/[^0-9.\-]/g, '')` para limpiar separadores de miles y moneda
- Siempre filtrar filas con `NaN` antes de enviar a la BD

---

## Errores Personalizados

Los errores están en `src/errors/index.js` y son lanzados automáticamente por `BaseScraper`:

| Error | Cuándo se lanza |
|---|---|
| `BrowserNotInitializedError` | Se llama un método sin hacer `start()` |
| `NavigationError` | `goto()` falla tras todos los reintentos |
| `SelectorNotFoundError` | `waitForSelector()` falla tras todos los reintentos |

## Fuentes de Datos Conocidas

### BVC — Renta Variable (acciones colombianas)
```
URL: https://www.bvc.com.co/mercado-local-en-linea?tab=renta_variable
Sección: Renta variable → Mercado local → Contado
```
- La tabla se carga con JavaScript; siempre `waitForSelector` antes de `evaluate`
- El selector de fecha está en un `<div>` dropdown — hacer clic para cambiar fecha
- Columnas en la tabla: Nemotécnico, Último precio, Variación %, Volúmenes, Cantidad, Variación absoluta, Precio apertura, Precio máximo, Precio mínimo, Precio promedio
- Mapeo a BD: `Nemotécnico → symbol`, `Precio apertura → open`, `Precio máximo → high`, `Precio mínimo → low`, `Último precio → close`, `Volúmenes → volume`
- Números con comas como separador de miles: usar `replace(/,/g, '')` antes de `parseFloat`

### BVC — Índices Accionarios
```
URL: https://www.bvc.com.co/mercado-local-en-linea?tab=indices_accionarios
```
- Sub-pestañas: Accionarios | Renta fija | Mercado monetario
- Columnas: Índices, Valor hoy, Valor ayer, Variación absoluta, Variación porcentual
- Para esta tabla: `open = valor_ayer`, `close = valor_hoy`

### Yahoo Finance — Histórico de ETFs
```
URL: https://finance.yahoo.com/quote/{SYMBOL}/history/
CSV: https://query1.finance.yahoo.com/v7/finance/download/{SYMBOL}?period1={UNIX}&period2={UNIX}&interval=1d&events=history
```
- Símbolos del portafolio: `VOO`, `SPY`, `QQQ`, `IVV`, `EEM`, `GLD`
- Columnas CSV: Date, Open, High, Low, Close*, Adj Close, Volume
- Fechas en formato `YYYY-MM-DD` (ya ISO, sin conversión)
- Números sin comas (punto decimal)

## Portafolio Completo de Activos

```javascript
// Acciones BVC (scraping desde bvc.com.co)
const ACTIVOS_BVC = [
  'ECOPETROL', 'ISA', 'GEB', 'PFCIBEST', 'CIBEST',
  'PROMIGAS', 'CELSIA', 'CORFICOLCF', 'PFGRUPSURA',
  'GRUPOSURA', 'NUTRESA', 'BOGOTA'
]

// ETFs globales (scraping desde Yahoo Finance)
const ETFS_GLOBALES = ['VOO', 'SPY', 'QQQ', 'IVV', 'EEM', 'GLD']

// Índices BVC (referencia de mercado)
const INDICES_BVC = ['MSCI COLCAP', 'COLIR', 'COLTES', 'COLIBR']
```
| `RetryLimitError` | Cualquier operación con retry supera el límite |

