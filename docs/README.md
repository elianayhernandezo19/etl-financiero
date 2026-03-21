# Documentación — ETL Financiero

> Proyecto académico — Materia: Análisis de Algoritmos  
> Universidad: UQ (UQVirtual)  
> Fuente principal de datos: Bolsa de Valores de Colombia (BVC)

---

## Índice de Documentos

| Archivo | Descripción |
|---|---|
| [glosario.md](./glosario.md) | Términos financieros y técnicos explicados desde cero |
| [requerimiento-1-etl.md](./requerimiento-1-etl.md) | Requerimiento 1: ETL completo con diagramas |
| [arquitectura.md](./arquitectura.md) | Arquitectura del sistema con diagramas Mermaid |
| [fuentes-datos.md](./fuentes-datos.md) | Guía detallada de las fuentes de datos (BVC + Yahoo Finance) |
| [portafolio-activos.md](./portafolio-activos.md) | Portafolio de 20+ activos que se van a extraer |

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
