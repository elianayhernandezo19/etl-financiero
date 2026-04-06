# Despliegue CI/CD — nota de migración a Render

> Nota: El contenido histórico de este documento describía un pipeline basado
> en la construcción de imágenes Docker y su despliegue a una VPS mediante
> `docker save` / `docker load`. Ese flujo está obsoleto en este repositorio.
> La estrategia recomendada hoy es desplegar en Render (o en un host que use
> un registro de contenedores moderno). Más abajo se explican las opciones.

## Enfoque recomendado: Render (autodeploy desde GitHub)

Render puede desplegar automáticamente tus servicios conectados a GitHub. Dos
opciones prácticas:

- **Opción A — Usar `render.yaml` incluido en el repo**
  - Render detecta `render.yaml` y crea los servicios (Web Service / Static
    Site / Background Worker) según la definición. Es la forma declarativa y
    reproducible.

- **Opción B — Conectar el repositorio y usar la UI de Render**
  - En la dashboard de Render, crea un nuevo Web Service apuntando al repo y a
    la rama principal. Configura Build Command (por ejemplo `npm install`) y
    Start Command (`npm start`).

Pasos mínimos para un Web Service en Render:

1. En Render: New → Web Service → Connect to GitHub → elige repo y branch.
2. Build Command: `npm install`
3. Start Command: `npm start`
4. En la sección de Databases, crea o importa tu PostgreSQL y usa Attach →
   selecciona el Web Service para inyectar `DATABASE_URL`.

---

## Alternativas para CI/CD (si no usas Render)

- **Trigger remoto:** usa GitHub Actions para empaquetar artefactos y llamar a
  la API de tu host (por ejemplo, la API de Render) para lanzar un deploy.
- **Publicar imagen en un registry** (GHCR, Docker Hub) y configurar el host
  para hacer `docker pull`. Evita el patrón `docker save`/`scp`/`docker load`.

---

## Notas sobre Playwright y dependencias nativas

Si tu proyecto usa Playwright (descarga de binarios de navegador), ten en
cuenta que:

- Las imágenes o los runners deben disponer de los navegadores requeridos o
  instalar Playwright durante la fase de build (`npx playwright install`).
- En Render Managed Web Services puede faltar soporte para navegadores; para
  scrapers pesados considera ejecutar jobs en un worker controlado o un VPS
  configurado con los binarios necesarios.

---

## Migración de un pipeline Docker existente

Si antes usabas un pipeline que generaba `.tar` con `docker save` y lo
transfería por SCP, las opciones para migrar son:

1. Convertir el pipeline para publicar la imagen en un registry (GHCR/Docker
   Hub) y usar `docker pull` en el host objetivo.
2. Usar Render y delegar el proceso de build/despliegue en su plataforma.
3. Implementar un Action que invoque la API de Render para forzar un deploy.

---

Si quieres, puedo generar ejemplos de `render.yaml` adicionales para cada
servicio (ETL, API, Web) y un pequeño workflow de GitHub Actions que invoque
la API de Render.

| `latest`  | `main`      | Producción — cron diario real               |
| `quality` | `quality`   | Staging/QA — pruebas antes de promover      |

Para usar el tag `quality` en la VPS de staging:
```yaml
image: etl-financiero:quality
```

---

## Diagnóstico de Fallos Comunes

| Síntoma | Causa probable | Solución |
|---|---|---|
| `Tar not found: /tmp/dist/...` | SCP falló silenciosamente | Revisar logs del paso SCP; verificar permisos en `/tmp` de la VPS |
| `Permission denied (publickey)` | `VPS_SSH_KEY` incorrecta o no está en `authorized_keys` | Re-generar par de claves, re-copiar al secret |
| `docker: command not found` en VPS | Docker no instalado o no en `$PATH` del usuario SSH | `sudo apt install docker.io` + agregar usuario al grupo docker |
| Build falla en `playwright install` | Sin acceso a internet desde el runner | Verificar que el runner de GitHub tiene acceso a `playwright.azureedge.net` |
| Imagen muy grande (>2 GB) | Playwright Chromium pesa ~300 MB + deps de sistema | Normal. El `.tar` pesa ~700 MB comprimido. El tiempo de SCP varía según el ancho de banda de la VPS |

---

## Tamaño Estimado de la Imagen

| Capa | Tamaño aprox. |
|---|---|
| `node:20-slim` base | ~80 MB |
| Dependencias de sistema (apt) | ~120 MB |
| `node_modules` (producción) | ~250 MB |
| Playwright Chromium binario | ~300 MB |
| Código fuente (`src/`) | <5 MB |
| **Total imagen** | **~750 MB** |
| **Tar exportado** | **~680 MB** |

El tiempo de upload via SCP a la VPS depende del ancho de banda. En una conexión de
100 Mbps suele tomar entre 1 y 3 minutos.
