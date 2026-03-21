# ETL Financiero — Documentación

> Proyecto académico — Materia: Análisis de Algoritmos  
> Universidad: UQ (UQVirtual)  
> Fuente principal de datos: Bolsa de Valores de Colombia (BVC)

---

## Cómo leer esta documentación

La documentación está organizada como un libro con tres capítulos. Cada capítulo tiene su propio propósito:

| Capítulo | Para qué sirve |
|---|---|
| [📚 01 — Proyecto](#capítulo-1-proyecto) | Contexto académico: qué pide la materia, qué activos usamos y el glosario |
| [🌐 02 — Fuentes de Datos](#capítulo-2-fuentes-de-datos) | Dónde viven los datos: URLs, columnas, comportamiento de cada sitio |
| [⚙️ 03 — Ingeniería](#capítulo-3-ingeniería) | Cómo está construido el sistema: arquitectura, scraping, base de datos |

---

## Capítulo 1 — Proyecto

> *Contexto académico y financiero. Sin código.*

| Documento | Descripción |
|---|---|
| [requerimiento-1-etl.md](./01-proyecto/requerimiento-1-etl.md) | Qué pide el requerimiento 1 de la materia, requisitos y estado |
| [portafolio-activos.md](./01-proyecto/portafolio-activos.md) | Los 22 activos seleccionados (acciones BVC + ETFs + índices) |
| [glosario.md](./01-proyecto/glosario.md) | Términos financieros y técnicos explicados desde cero |

---

## Capítulo 2 — Fuentes de Datos

> *Dónde están los datos, cómo se navegan los sitios, qué devuelven.*

| Documento | Descripción |
|---|---|
| [fuentes-datos.md](./02-datos/fuentes-datos.md) | Guía maestra: BVC + Yahoo Finance con URLs y estrategia de scraping |
| [bvc-mercado-global-colombiano.md](./02-datos/bvc-mercado-global-colombiano.md) | Detalle del tab MGC: columnas reales, activos disponibles, diferencias con Mercado Local |

---

## Capítulo 3 — Ingeniería

> *Cómo está construido el sistema. Para desarrolladores.*

| Documento | Descripción |
|---|---|
| [arquitectura.md](./03-ingenieria/arquitectura.md) | Diagrama de clases y flujo completo del sistema ETL |
| [plan-desarrollo.md](./03-ingenieria/plan-desarrollo.md) | Plan de desarrollo con 7 fases, decisiones técnicas y checklist |

---

## Entrega Académica

| Documento | Descripción |
|---|---|
| [informe-final.md](./informe-final.md) | Informe de entrega para la Universidad del Quindío — se actualiza progresivamente |

---

## ¿Qué hace este proyecto en una sola oración?

> **Descarga automáticamente precios históricos de acciones colombianas y ETFs globales, los limpia y los guarda en una base de datos para poder analizarlos matemáticamente.**

---

## Vista rápida del sistema

```mermaid
flowchart LR
    BVC["🌐 BVC\nbvc.com.co"]
    YF["🌐 Yahoo Finance\nfinance.yahoo.com"]
    E["📥 EXTRACCIÓN\nPlaywright scraper"]
    T["🔧 TRANSFORMACIÓN\nLimpieza y normalización"]
    L["💾 CARGA\nPostgreSQL"]
    CRON["⏰ Scheduler\nnode-cron"]

    BVC --> E
    YF --> E
    E --> T
    T --> L
    CRON -->|"Dispara cada día"| E
```

---

## Comandos esenciales

```bash
# Inicializar la base de datos (solo la primera vez)
npm run db:init

# Ejecutar el ETL una sola vez (modo inmediato)
node app.js --now

# Dejar el sistema corriendo con cron automático
npm start
```
