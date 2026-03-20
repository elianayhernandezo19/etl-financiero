---
description: "Usar cuando se escriba o modifique código de scraping con Playwright, se agreguen selectores, se navegue a URLs financieras o se procesen datos extraídos de tablas HTML."
applyTo: "src/scrapers/**"
---

# Guías de Scraping con Playwright

## Principios de Scraping Ético

1. Siempre incluir `await delay()` entre acciones (mínimo 2000 ms)
2. Usar `headless: true` en producción
3. Identificar el cliente con un `userAgent` descriptivo
4. Solo acceder a URLs públicas y sin autenticación
5. No automatizar clics en formularios de login ni evadir captchas

## Estructura Base del Scraper

```js
const browser = await chromium.launch({ headless: true })
const context = await browser.newContext({ userAgent: '...' })
const page    = await context.newPage()

try {
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 })
  await delay()
  // lógica de extracción
} catch (err) {
  logger.error(`Error: ${err.message}`)
  return []
} finally {
  await browser.close()
}
```

- Siempre cerrar el navegador en el bloque `finally`
- Retornar `[]` en caso de error, nunca lanzar la excepción hacia arriba sin capturar

## Extracción de Tablas HTML

```js
const rows = await page.$$eval('table tbody tr', (trs) =>
  trs.map((tr) => {
    const tds = tr.querySelectorAll('td')
    return {
      date:   tds[0]?.textContent.trim(),
      open:   parseFloat(tds[1]?.textContent.replace(/,/g, '')),
      high:   parseFloat(tds[2]?.textContent.replace(/,/g, '')),
      low:    parseFloat(tds[3]?.textContent.replace(/,/g, '')),
      close:  parseFloat(tds[4]?.textContent.replace(/,/g, '')),
      volume: parseInt(tds[6]?.textContent.replace(/,/g, ''), 10),
    }
  })
)
```

- Usar `replace(/,/g, '')` para limpiar separadores de miles antes de parsear
- Filtrar filas con `NaN` antes de enviar a la BD: `rows.filter(r => !isNaN(r.open))`

## Esperas

- Preferir `page.waitForSelector(selector)` sobre `page.waitForTimeout(ms)` cuando sea posible
- Para contenido dinámico (React/Vue), esperar el selector del dato, no solo `domcontentloaded`

## Variables de Entorno

- La URL objetivo se lee desde `env.TARGET_URL` (configurada en `.env`)
- No hardcodear URLs dentro del scraper
