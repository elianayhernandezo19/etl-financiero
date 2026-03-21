---
description: "Usar cuando se trabaje con consultas SQL, el pool de PostgreSQL, migraciones o la tabla stock_data. Cubre patrones de inserción, manejo de errores y convenciones de esquema."
applyTo: "src/db/**"
---

# Guías de Base de Datos

## Pool de Conexiones

- Importar siempre el pool desde `src/db/connection.js`, nunca instanciar un `Client` o `Pool` propio
- No llamar `pool.end()` en módulos de uso general — solo en scripts de un único uso como `schema.js`

```js
import { pool } from '../db/connection.js'

const result = await pool.query('SELECT * FROM stock_data WHERE symbol = $1', [symbol])
```

## Consultas Parametrizadas

- Usar siempre `$1, $2, ...` como placeholders — nunca interpolar valores directamente en el string SQL
- Esto previene inyección SQL

```js
// ✅ Correcto
await pool.query('INSERT INTO stock_data (symbol, date) VALUES ($1, $2)', [symbol, date])

// ❌ Incorrecto
await pool.query(`INSERT INTO stock_data (symbol, date) VALUES ('${symbol}', '${date}')`)
```

## Inserción con Deduplicación

- Toda inserción en `stock_data` debe usar `ON CONFLICT (symbol, date, source) DO NOTHING`
- El campo `source` es obligatorio — identifica de dónde vino el dato
- Valores válidos de `source`: `'bvc-local'`, `'bvc-global'`, `'yahoo-finance'`, `'bvc-indices'`

```js
const query = `
  INSERT INTO stock_data (symbol, date, source, open, close, high, low, volume)
  VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
  ON CONFLICT (symbol, date, source) DO NOTHING
`
```

## Manejo de Errores

- Envolver todas las queries en `try/catch`
- Usar `logger.error()` para registrar el mensaje, nunca `console.error` directo

## Tipos de Datos

| Campo       | Tipo SQL        | Tipo JS      | Notas                              |
|-------------|-----------------|--------------|------------------------------------|
| symbol      | VARCHAR(20)     | string       |                                    |
| date        | DATE            | string ISO   | Formato `YYYY-MM-DD`               |
| source      | VARCHAR(30)     | string       | `bvc-local`, `bvc-global`, `yahoo-finance`, `bvc-indices` |
| open        | NUMERIC(12,4)   | number       |                                    |
| close       | NUMERIC(12,4)   | number       |                                    |
| high        | NUMERIC(12,4)   | number       |                                    |
| low         | NUMERIC(12,4)   | number       |                                    |
| volume      | NUMERIC(20,2)   | number       | Volumen monetario COP con decimales |
| inserted_at | TIMESTAMPTZ     | Date         | `DEFAULT NOW()` — auditoría         |

## Consultas Útiles del Proyecto

```sql
-- Ver cobertura de datos por símbolo y fuente
SELECT symbol, source, COUNT(*) as registros, MIN(date) as inicio, MAX(date) as fin
FROM stock_data
GROUP BY symbol, source ORDER BY source, registros DESC;

-- Resumen de auditoría por fuente de extracción
SELECT source, COUNT(*) as registros, MIN(inserted_at) as primera_carga, MAX(inserted_at) as ultima_carga
FROM stock_data GROUP BY source;

-- Verificar activos con menos de 1000 registros (posibles vacíos)
SELECT symbol, source, COUNT(*) as registros
FROM stock_data GROUP BY symbol, source HAVING COUNT(*) < 1000;

-- Obtener serie temporal de un activo para análisis
SELECT date, open, high, low, close, volume, source
FROM stock_data WHERE symbol = 'ECOPETROL'
ORDER BY date ASC;

-- Comparar dos activos en el mismo rango de fechas
SELECT a.date, a.close AS ecopetrol, b.close AS voo
FROM stock_data a
JOIN stock_data b ON a.date = b.date
WHERE a.symbol = 'ECOPETROL' AND a.source = 'bvc-local'
  AND b.symbol = 'VOO' AND b.source = 'yahoo-finance'
ORDER BY a.date;

-- Ver registros más recientes insertados (auditoría)
SELECT symbol, date, source, inserted_at
FROM stock_data ORDER BY inserted_at DESC LIMIT 20;
```

## Símbolos Válidos del Portafolio

Los únicos símbolos que deben insertarse son los del portafolio de 22 activos:
- **BVC Colombia**: `ECOPETROL`, `ISA`, `GEB`, `PFCIBEST`, `CIBEST`, `PROMIGAS`, `CELSIA`, `CORFICOLCF`, `PFGRUPSURA`, `GRUPOSURA`, `NUTRESA`, `BOGOTA`
- **ETFs globales**: `VOO`, `SPY`, `QQQ`, `IVV`, `EEM`, `GLD`
- **Índices BVC**: `MSCI COLCAP`, `COLIR`, `COLTES`, `COLIBR`
