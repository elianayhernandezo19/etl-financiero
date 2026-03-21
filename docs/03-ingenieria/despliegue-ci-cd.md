# Despliegue CI/CD — Build & Load Docker Image to VPS

## Resumen

El pipeline de CI/CD automatiza la **compilación de la imagen Docker y su despliegue
a la VPS** cada vez que se hace push a las ramas `main` o `quality`.

No se usa un registry intermedio (Docker Hub, GHCR). La imagen se exporta como
archivo `.tar`, se sube vía SCP y se carga directamente con `docker load` en la VPS.
Esto simplifica la configuración y evita la necesidad de autenticación en un registry.

---

## Flujo del Pipeline

```
push a main / quality
       │
       ▼
┌─────────────────────┐
│  1. Checkout        │  git clone del repositorio
└────────┬────────────┘
         │
         ▼
┌─────────────────────┐
│  2. Determinar tag  │  main → latest  |  quality → quality
└────────┬────────────┘
         │
         ▼
┌─────────────────────┐
│  3. docker build    │  Construye la imagen multi-stage
└────────┬────────────┘
         │
         ▼
┌─────────────────────┐
│  4. docker save     │  Exporta la imagen como .tar
└────────┬────────────┘
         │
         ▼
┌─────────────────────┐
│  5. SCP upload      │  Sube el .tar a /tmp en la VPS
└────────┬────────────┘
         │
         ▼
┌─────────────────────┐
│  6. docker load     │  Carga la imagen en Docker de la VPS
│     + rm tar        │  Elimina el .tar para liberar espacio
└─────────────────────┘
```

---

## Archivo del Workflow

**Ruta:** `.github/workflows/deploy.yml`

### Activación

```yaml
on:
  push:
    branches: [ "main", "quality" ]
```

El workflow se ejecuta automáticamente al hacer push a:

| Rama      | Tag de imagen |
|-----------|---------------|
| `main`    | `latest`      |
| `quality` | `quality`     |

### Pasos clave

**Paso 2 — Determinar tag:**
```yaml
- name: Decide tag based on branch
  id: tagger
  run: |
    if [ "$BRANCH" = "main" ]; then
      echo "tag=latest" >> $GITHUB_OUTPUT
    elif [ "$BRANCH" = "quality" ]; then
      echo "tag=quality" >> $GITHUB_OUTPUT
    fi
```

**Paso 3 — Build:**
```bash
docker build -t "${IMAGE_NAME}:${TAG}" .
```
Usa el `Dockerfile` multi-stage del proyecto. Ver [arquitectura.md](arquitectura.md) para
detalle de las 3 etapas (system-deps → npm-install → final).

**Paso 4 — Exportar como tar:**
```bash
docker save "${IMAGE_NAME}:${TAG}" -o "dist/${IMAGE_NAME}_${TAG}.tar"
chmod 644 "dist/${IMAGE_NAME}_${TAG}.tar"
```
El archivo queda en `dist/` dentro del runner de GitHub. El `chmod 644` garantiza que
el usuario de la VPS pueda leer el archivo al hacer `docker load`.

**Paso 5 — SCP a la VPS:**
Usa la action `appleboy/scp-action@v0.1.7`. Sube el `.tar` al directorio `/tmp` de
la VPS. Con `target: "/tmp"` y `source: "dist/..."`, el archivo queda en:
```
/tmp/dist/${IMAGE_NAME}_${TAG}.tar
```

**Paso 6 — docker load en la VPS:**
Usa `appleboy/ssh-action@v1.0.3`. Ejecuta:
```bash
docker load -i "/tmp/dist/${IMAGE_NAME}_${TAG}.tar"
rm -f "/tmp/dist/${IMAGE_NAME}_${TAG}.tar"
```
La imagen queda disponible localmente en la VPS. Para usarla, hacer `docker compose pull`
o referenciarla directamente en el `docker-compose.yml` de la VPS.

---

## Variables y Secretos Necesarios

Deben estar configurados en **Settings → Secrets and variables → Actions** del repositorio.

### Repository Variables (`vars.*`)

| Variable     | Valor ejemplo         | Descripción                               |
|--------------|-----------------------|-------------------------------------------|
| `IMAGE_NAME` | `arangovillarraga.com`| Nombre/prefijo de la imagen Docker        |
| `VPS_HOST`   | `93.188.161.127`      | IP o dominio de la VPS                    |
| `VPS_PORT`   | `22`                  | Puerto SSH de la VPS                      |
| `VPS_USER`   | `afva`                | Usuario SSH en la VPS                     |

### Repository Secrets (`secrets.*`)

| Secret        | Descripción                                                       |
|---------------|-------------------------------------------------------------------|
| `VPS_SSH_KEY` | Clave privada SSH para autenticarse en la VPS (formato PEM/RSA)  |

---

## Cómo Configurar `VPS_SSH_KEY`

### 1. Generar par de claves en la VPS (si no existe)

```bash
ssh-keygen -t ed25519 -C "github-actions-etl" -f ~/.ssh/github_actions
```

### 2. Agregar la clave pública a `authorized_keys`

```bash
cat ~/.ssh/github_actions.pub >> ~/.ssh/authorized_keys
chmod 600 ~/.ssh/authorized_keys
```

### 3. Copiar la clave privada al Secret de GitHub

```bash
cat ~/.ssh/github_actions
# Copiar TODO el contenido (incluye -----BEGIN y -----END)
```

Ir a: `GitHub → Repo → Settings → Secrets → Actions → New repository secret`
- **Name:** `VPS_SSH_KEY`
- **Value:** contenido completo del archivo `github_actions` (clave privada)

### 4. Verificar la conexión localmente antes de hacer push

```bash
ssh -i ~/.ssh/github_actions -p 22 afva@93.188.161.127 "echo Conexion OK"
```

---

## Uso de la Imagen en la VPS

Una vez que el pipeline carga la imagen, se puede usar de dos formas:

### Opción A — docker compose (recomendado)

En el `docker-compose.yml` de la VPS, referenciar la imagen por nombre en lugar de
hacer build local:

```yaml
services:
  app:
    image: arangovillarraga.com:latest   # ← imagen cargada por el pipeline
    # build: .  ← comentar o eliminar
    restart: unless-stopped
    env_file: .env
    environment:
      DB_HOST: postgres
      HEADLESS: 'true'
      DOCKER: 'true'
    depends_on:
      postgres:
        condition: service_healthy
```

Después de que el pipeline carga la nueva imagen:

```bash
# En la VPS — reiniciar solo el contenedor app con la nueva imagen
docker compose up -d --no-deps app
```

### Opción B — docker run directo

```bash
docker run -d \
  --name etl_financiero_app \
  --env-file /ruta/.env \
  -e DB_HOST=<ip_postgres> \
  -e HEADLESS=true \
  -e DOCKER=true \
  arangovillarraga.com:latest
```

---

## Estrategia de Tags

| Tag       | Rama fuente | Uso                                         |
|-----------|-------------|---------------------------------------------|
| `latest`  | `main`      | Producción — cron diario real               |
| `quality` | `quality`   | Staging/QA — pruebas antes de promover      |

Para usar el tag `quality` en la VPS de staging:
```yaml
image: arangovillarraga.com:quality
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
