# BVC — Mercado Global Colombiano (MGC)

> Sub-tab de Renta Variable donde la BVC lista activos internacionales
> (ETFs, acciones de EE.UU., Latinoamérica y Europa) negociados en **pesos colombianos (COP)**.

---

## URL directa

```
https://www.bvc.com.co/mercado-local-en-linea?tab=renta-variable_mercado-global-colombiano
```

> ⚠️ La URL usa guiones (`-`), no guiones bajos (`_`), en el valor del tab.  
> El tab MGC está dentro de la sección Renta Variable, como sub-tab junto a "Mercado local".

---

## Diferencias vs. Mercado Local

| Característica | Mercado Local | Mercado Global (MGC) |
|---|---|---|
| Activos | Acciones colombianas (ECOPETROL, ISA…) | ETFs y acciones internacionales en COP |
| Columnas de precio | **11 columnas** con Open, High, Low, Close | **7 columnas** SIN Open/High/Low |
| Campos OHLCV | Completo (O, H, L, C, V) | Solo Close + Volume |
| Precios | COP (pesos colombianos) | COP (equivale al precio USD × TRM) |
| Típico n.° activos | ~31 activos por día | ~22–49 activos por día |

---

## Columnas de la tabla MGC (7 columnas)

| Col | Encabezado BVC | Campo en BD | Notas |
|---|---|---|---|
| 0 | Nemotécnico | `symbol` | Ej: `CSPXCO`, `VOOCO`, `MSFTCO` |
| 1 | Último precio | `close` | Precio de cierre en COP |
| 2 | Variación porcentual | — | Skip — contiene `[object Object]` |
| 3 | Volúmenes | `volume` | Valor monetario total negociado en COP |
| 4 | Cantidad | — | Skip — número de unidades negociadas |
| 5 | Variación absoluta | — | Skip |
| 6 | Emisor / Nombre | `emisor` | Nombre completo del fondo o empresa |

> ⚠️ Como MGC NO tiene columnas de apertura, máximo ni mínimo, al guardar en `stock_data`
> se asigna `open = high = low = close` (valor del cierre).

---

## Activos típicos del MGC (2026/03/20 — 22 con datos)

| Nemotécnico | Emisor | Cierre COP |
|---|---|---|
| `CSPXCO` | iShares Core S&P 500 UCITS ETF | 2,605,400 |
| `SGLDCO` | Invesco Physical Gold ETC | 1,634,000 |
| `VOOCO` | Vanguard S&P 500 | 2,278,980 |
| `MSFTCO` | Microsoft | 1,439,000 |
| `TSLACO` | Tesla Inc | 1,400,000 |
| `AMZNCO` | Amazon.com | 760,000 |
| `NVDACO` | NVIDIA Corp | 674,600 |
| `CEMACO` | iShares MSCI EM Asia UCITS ETF | 914,500 |
| `GOOGLCO` | Alphabet Inc | 1,117,880 |
| `PBRCO` | Petrobras | 70,500 |
| `NUCO` | NU Holdings | 52,000 |
| `IBITCO` | iShares Bitcoin Trust ETF | 151,000 |

> Los activos con `"-"` en precio ese día (sin transacciones) son filtrados automáticamente
> por el scraper (close = NaN → excluidos).

---

## Convención de nomenclatura

Los nemotécnicos del MGC terminan en `CO`:
- `VOOCO` = VOO en Colombia
- `CSPXCO` = CSPX en Colombia  
- `MSFTCO` = MSFT en Colombia

Esto los distingue de los símbolos del Mercado Local y de Yahoo Finance.

---

## Relación con el portafolio del proyecto

Los 6 ETFs del portafolio (VOO, SPY, QQQ, IVV, EEM, GLD) tienen equivalentes en el MGC
con el sufijo `CO`, pero **el proyecto usa Yahoo Finance** para esos ETFs (datos en USD
con historial completo de 5+ años). El MGC sirve como fuente complementaria.
