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

- Toda inserción en `stock_data` debe usar `ON CONFLICT (symbol, date) DO NOTHING`

```js
const query = `
  INSERT INTO stock_data (symbol, date, open, close, high, low, volume)
  VALUES ($1, $2, $3, $4, $5, $6, $7)
  ON CONFLICT (symbol, date) DO NOTHING
`
```

## Manejo de Errores

- Envolver todas las queries en `try/catch`
- Usar `logger.error()` para registrar el mensaje, nunca `console.error` directo

## Tipos de Datos

| Campo    | Tipo SQL        | Tipo JS      |
|----------|-----------------|--------------|
| symbol   | VARCHAR(20)     | string       |
| date     | DATE            | string ISO   |
| open     | NUMERIC(12,4)   | number       |
| close    | NUMERIC(12,4)   | number       |
| high     | NUMERIC(12,4)   | number       |
| low      | NUMERIC(12,4)   | number       |
| volume   | BIGINT          | number (int) |
