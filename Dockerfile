# ══════════════════════════════════════════════════════════════════════════════
#  ETL Financiero — Dockerfile multi-stage
# ══════════════════════════════════════════════════════════════════════════════

# ─────────────────────────────────────────────────────────────────────────────
# STAGE 1 — system-deps
# Instala las dependencias del sistema para Playwright Chromium.
# Se hace en stage separado para que el cache de apt no invalide
# el cache de npm si solo cambia el código.
# ─────────────────────────────────────────────────────────────────────────────
FROM node:20-slim AS system-deps

# Instalar dependencias del sistema requeridas por Chromium headless en Linux.
# Lista mínima verificada para Debian Bookworm (node:20-slim).
# NO instalar Xvfb ni xserver — no necesario en modo headless.
RUN apt-get update && apt-get install -y --no-install-recommends \
    # Chromium core
    libnss3 \
    libnspr4 \
    libatk1.0-0 \
    libatk-bridge2.0-0 \
    libcups2 \
    libdrm2 \
    libxkbcommon0 \
    libxcomposite1 \
    libxdamage1 \
    libxfixes3 \
    libxrandr2 \
    libgbm1 \
    libasound2 \
    # Fuentes y rendering
    libpango-1.0-0 \
    libpangocairo-1.0-0 \
    libcairo2 \
    # Necesario para descargar el binario de Playwright
    ca-certificates \
    # wget para healthcheck si se necesita
    wget \
  # Limpiar cache de apt para reducir tamaño de capa
  && rm -rf /var/lib/apt/lists/*


# ─────────────────────────────────────────────────────────────────────────────
# STAGE 2 — npm-install
# Instala dependencias Node.js y descarga el binario de Chromium.
# Usa npm ci para instalación reproducible desde package-lock.json.
# ─────────────────────────────────────────────────────────────────────────────
FROM system-deps AS npm-install

WORKDIR /app

# Copiar SOLO los manifiestos de paquetes primero.
# Si solo cambia el código fuente (no package.json), Docker reutiliza
# este layer cacheado → build mucho más rápido en iteraciones.
COPY package.json package-lock.json ./

# Instalar dependencias de producción únicamente
RUN npm ci --omit=dev --ignore-scripts

# Descargar el binario de Chromium en la ruta controlada.
# PLAYWRIGHT_BROWSERS_PATH=/app/.browsers → directorio dentro del proyecto,
# accesible para el usuario no-root en el stage final.
ENV PLAYWRIGHT_BROWSERS_PATH=/app/.browsers
RUN npx playwright install chromium


# ─────────────────────────────────────────────────────────────────────────────
# STAGE 3 — final
# Imagen de producción mínima: sin herramientas de build, sin root.
# ─────────────────────────────────────────────────────────────────────────────
FROM system-deps AS final

WORKDIR /app

# ── Crear usuario no-root ─────────────────────────────────────────────────
# uid/gid 1001 — no existe en la imagen base → sin conflictos con sistema.
# Sin contraseña, sin home externo, sin acceso sudo.
RUN groupadd --gid 1001 etl \
  && useradd --uid 1001 --gid etl --shell /bin/sh --no-create-home etl

# ── Copiar artefactos del stage de build ──────────────────────────────────
# node_modules (solo prod)
COPY --from=npm-install --chown=etl:etl /app/node_modules ./node_modules

# Binario de Chromium descargado por Playwright
COPY --from=npm-install --chown=etl:etl /app/.browsers ./.browsers

# Código fuente de la aplicación
COPY --chown=etl:etl src/      ./src/
COPY --chown=etl:etl scripts/  ./scripts/
COPY --chown=etl:etl app.js    ./app.js
COPY --chown=etl:etl package.json ./package.json

# ── Variables de entorno de producción ───────────────────────────────────
# PLAYWRIGHT_BROWSERS_PATH → donde Playwright busca el binario de Chromium
ENV PLAYWRIGHT_BROWSERS_PATH=/app/.browsers

# NODE_ENV → activa optimizaciones de Node y deshabilita devtools
ENV NODE_ENV=production

# HEADLESS → Chromium siempre sin interfaz gráfica en el contenedor
ENV HEADLESS=true

# DOCKER=true → BaseScraper puede detectar que corre en contenedor
# y forzar --no-sandbox automáticamente (ya está configurado en BaseScraper)
ENV DOCKER=true

# ── Seguridad ─────────────────────────────────────────────────────────────
# Cambiar al usuario no-root ANTES de cualquier comando de runtime.
# Todos los procesos hijos (Chromium incluido) correrán como uid 1001.
USER etl

# ── Directorio de logs (escrito por la app en runtime) ───────────────────
# Se crea como root arriba — el usuario etl solo necesita permisos de escritura
# en ./logs/ que se monta como volumen desde docker-compose.

# ── Healthcheck ───────────────────────────────────────────────────────────
# Verifica que Node.js pueda importar la app sin errores al inicio.
HEALTHCHECK --interval=30s --timeout=10s --start-period=15s --retries=3 \
  CMD node -e "import('./app.js').catch(()=>process.exit(1))" || exit 1

# ── Punto de entrada ──────────────────────────────────────────────────────
# --enable-source-maps → stack traces legibles en producción
# La señal SIGTERM la maneja node-cron limpiamente
CMD ["node", "--enable-source-maps", "app.js"]
