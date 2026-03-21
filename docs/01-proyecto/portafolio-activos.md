# Portafolio de Activos — 22 Activos Seleccionados

> Mínimo requerido: **20 activos** con **5 años** de historia diaria.  
> Este portafolio cubre acciones colombianas de alta liquidez + ETFs globales relevantes para el inversor local.

---

## Resumen ejecutivo

```mermaid
pie title Distribución del portafolio por tipo
    "Acciones BVC Colombia" : 12
    "ETFs Globales (S&P 500 / Nasdaq)" : 6
    "Índices BVC" : 4
```

---

## Grupo 1: Acciones del Mercado Local Colombiano (BVC)

Fuente: `https://www.bvc.com.co/mercado-local-en-linea?tab=renta_variable`  
Sección: **Renta variable > Mercado local > Contado**

| # | Símbolo (BVC) | Ticker Yahoo Finance | Empresa | Sector |
|---|---|---|---|---|
| 1 | `ECOPETROL` | `EC` | Ecopetrol S.A. | Energía / Petróleo |
| 2 | `ISA` | `IESFY` | Interconexión Eléctrica S.A. | Energía / Transmisión |
| 3 | `GEB` | `GBOGY` | Grupo de Energía de Bogotá | Energía / Gas |
| 4 | `PFCIBEST` | — | Cementos Argos Pref. | Construcción |
| 5 | `CIBEST` | — | Cementos Argos Ord. | Construcción |
| 6 | `PROMIGAS` | — | Promigas S.A. | Energía / Gas natural |
| 7 | `CELSIA` | — | Celsia S.A. E.S.P. | Energía / Eléctrica |
| 8 | `CORFICOLCF` | — | Corficolombiana | Financiero / Inversión |
| 9 | `PFGRUPSURA` | — | Grupo Sura Pref. | Financiero / Holding |
| 10 | `GRUPOSURA` | — | Grupo Sura Ord. | Financiero / Holding |
| 11 | `NUTRESA` | — | Grupo Nutresa | Consumo / Alimentos |
| 12 | `BOGOTA` | — | Banco de Bogotá | Financiero / Banca |

> **Nota:** Los tickers de Yahoo Finance para acciones colombianas pueden variar. Se usará la BVC como fuente primaria y Yahoo Finance como fuente secundaria (verificar disponibilidad).

---

## Grupo 2: ETFs Globales

Fuente: `https://finance.yahoo.com/quote/{TICKER}/history/`  
(datos públicos, sin autenticación)

| # | Símbolo | Nombre completo | Índice replicado | Bolsa |
|---|---|---|---|---|
| 13 | `VOO` | Vanguard S&P 500 ETF | S&P 500 | NYSE Arca |
| 14 | `SPY` | SPDR S&P 500 ETF Trust | S&P 500 | NYSE Arca |
| 15 | `QQQ` | Invesco QQQ Trust | NASDAQ-100 | Nasdaq |
| 16 | `IVV` | iShares Core S&P 500 ETF | S&P 500 | NYSE Arca |
| 17 | `EEM` | iShares MSCI Emerging Markets ETF | MSCI Emerging Markets | NYSE Arca |
| 18 | `GLD` | SPDR Gold Shares | Precio del oro | NYSE Arca |

> **Relevancia para el inversor colombiano:** VOO/SPY/QQQ son los ETFs más usados como referencia de inversión internacional. EEM incluye empresas latinoamericanas. GLD es cobertura ante devaluación del peso.

---

## Grupo 3: Índices BVC (referencia de mercado)

Fuente: `https://www.bvc.com.co/mercado-local-en-linea?tab=indices_accionarios`  
Sección: **Índices > Accionarios** y **Índices > Renta fija**

| # | Símbolo | Nombre completo | Tipo |
|---|---|---|---|
| 19 | `MSCI COLCAP` | MSCI Colombia Cap | Índice accionario (renta variable) |
| 20 | `COLIR` | Colombia Índice de Renta variable | Índice accionario total |
| 21 | `COLTES` | Colombia TES Index | Índice de renta fija (bonos gobierno) |
| 22 | `COLIBR` | Colombia IBR Index | Índice mercado monetario |

---

## Horizonte temporal

| Desde | Hasta | Días bursátiles estimados |
|---|---|---|
| 2021-01-01 | 2026-03-20 | ≈ 1.320 días |

```mermaid
timeline
    title Horizonte histórico (5+ años)
    2021 : Inicio del período
         : Pandemia en curso
         : Recuperación mercados
    2022 : Volatilidad por inflación global
         : Alza de tasas FED
    2023 : Estabilización
         : Reconfiguración cadenas valor
    2024 : Elecciones en Colombia y EE.UU.
         : Rally tecnológico (IA)
    2025 : Año de análisis completo
    2026 : Hasta marzo 2026 (fecha actual)
```

---

## Estructura del dataset unificado

Cuando todos los datos estén cargados en PostgreSQL, se puede consultar el dataset unificado:

```sql
-- Vista de todos los activos ordenados por fecha
SELECT symbol, date, open, high, low, close, volume
FROM stock_data
ORDER BY date, symbol;

-- Contar registros por símbolo
SELECT symbol, COUNT(*) as registros, MIN(date) as inicio, MAX(date) as fin
FROM stock_data
GROUP BY symbol
ORDER BY registros DESC;
```

**Esquema resultante:**

| date | ECOPETROL_close | ISA_close | VOO_close | SPY_close | ... |
|---|---|---|---|---|---|
| 2021-01-04 | 2340.00 | 18200.00 | 370.12 | 373.88 | ... |
| 2021-01-05 | 2355.00 | 18350.00 | NULL | NULL | ... |
| 2021-01-06 | 2290.00 | NULL | 372.45 | 376.11 | ... |

> Los `NULL` aparecen cuando un mercado estuvo cerrado ese día (festivo local vs. festivo americano).
