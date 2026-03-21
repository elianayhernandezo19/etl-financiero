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
    super({ headless: true, debug: false })
  }

  async onAfterStart() {
    // lógica post-inicio
  }

  async miMetodoDeExtraccion() {
    await this.start()
    try {
      await this.goto('https://...')
      await this.waitForSelector('table tbody')
      return await this.evaluate(() => { /* extracción */ })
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
| `this.getSelectOptions(sel)` | Lista opciones de un `<select>` |
| `this.click(sel)` | Clic con retry |
| `this.type(sel, text)` | Escritura con retry |
| `this.exists(sel)` | Comprueba si existe un selector |
| `this.screenshot(path)` | Captura de pantalla para depuración |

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
5. El bloqueo de imágenes/fuentes (`blockResources: true`) está activo por defecto

## Extracción de Tablas HTML

Usar `this.evaluate()` para extraer datos directamente desde el DOM:

```js
const rows = await this.evaluate(() =>
  Array.from(document.querySelectorAll('table tbody tr')).map((tr) => {
    const tds = tr.querySelectorAll('td')
    return {
      date:   tds[0]?.textContent.trim(),
      open:   parseFloat(tds[1]?.textContent.replace(/,/g, '')),
      high:   parseFloat(tds[2]?.textContent.replace(/,/g, '')),
      low:    parseFloat(tds[3]?.textContent.replace(/,/g, '')),
      close:  parseFloat(tds[4]?.textContent.replace(/,/g, '')),
      volume: parseInt(tds[6]?.textContent.replace(/,/g, ''), 10),
    }
  }).filter((r) => !isNaN(r.open))
)
```

- Usar `replace(/,/g, '')` antes de parsear para limpiar separadores de miles
- Siempre filtrar filas con `NaN` antes de enviar a la BD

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

