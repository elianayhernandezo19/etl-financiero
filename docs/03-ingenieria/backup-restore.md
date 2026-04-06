# Backup y Restauración de la Base de Datos (sin Docker)

Este documento muestra cómo crear backups y restaurarlos usando `pg_dump`
y `pg_restore` contra una base de datos PostgreSQL accesible por red (por
ejemplo la instancia gestionada en Render). Ya no asumimos ejecución dentro
de contenedores locales con `docker exec`.

## Principios

- Usar formato custom de `pg_dump` (`-F c`) para facilitar restauraciones con
  `pg_restore`.
- No subir dumps al repositorio; guarda los backups en una carpeta segura o en
  un almacenamiento externo.
- Para conectar directamente a la base (Render u otra), puedes usar `DATABASE_URL`
  o las variables `PGHOST`, `PGPORT`, `PGUSER`, `PGPASSWORD`, `PGDATABASE`.

---

## Credenciales y ejemplos de conexión

Recomendación: usa la variable `DATABASE_URL` que Render provee tras adjuntar
la base al servicio. Alternativamente, exporta las variables `PGHOST` etc.

PowerShell (temporal, para una sesión):

```powershell
#$env:PGPASSWORD = 'tu_contraseña'
#$env:PGHOST = 'db-host.render.com'
#$env:PGPORT = '5432'
#$env:PGUSER = 'usuario'
#$env:PGDATABASE = 'nombre_db'
```

Bash/macOS/Linux (temporal):

```bash
# export PGPASSWORD='tu_contraseña'
# export PGHOST='db-host.render.com'
# export PGPORT='5432'
# export PGUSER='usuario'
# export PGDATABASE='nombre_db'
```

Si tienes `DATABASE_URL`, muchas herramientas aceptan la cadena completa:

```bash
# Ejemplo de connection string:
# postgres://usuario:password@host:5432/nombre_db
```

---

## Crear un backup (formato custom)

Usando `pg_dump` y la variable `DATABASE_URL`:

```bash
# Guardar backup con fecha en Bash
BACKUP="backup_$(date +%Y%m%d_%H%M%S).dump"
pg_dump --format=custom --file="$BACKUP" "$DATABASE_URL"
# o usando variables PG* exportadas:
# pg_dump -F c -f "$BACKUP" -h "$PGHOST" -p "$PGPORT" -U "$PGUSER" "$PGDATABASE"
```

PowerShell equivalente (si prefieres):

```powershell
$backup = "backup_$(Get-Date -Format 'yyyyMMdd_HHmmss').dump"
# Usando connection string:
pg_dump --format=custom --file="$backup" $env:DATABASE_URL
# O con variables PG*:
# pg_dump -F c -f $backup -h $env:PGHOST -p $env:PGPORT -U $env:PGUSER $env:PGDATABASE
Write-Host "Backup guardado en: $backup"
```

---

## Restaurar un backup

Para restaurar desde un `.dump` en formato custom, `pg_restore` acepta una
connection string con `--dbname`.

```bash
# Usando DATABASE_URL
pg_restore --clean --if-exists --verbose --dbname="$DATABASE_URL" /ruta/al/backup.dump

# Usando variables PG*
pg_restore --clean --if-exists --verbose -h "$PGHOST" -p "$PGPORT" -U "$PGUSER" -d "$PGDATABASE" /ruta/al/backup.dump
```

PowerShell:

```powershell
pg_restore --clean --if-exists --verbose --dbname=$env:DATABASE_URL C:\ruta\al\backup.dump
```

Notas:
- `--clean --if-exists` elimina previamente objetos existentes para evitar
  conflictos; úsalo con precaución.
- Si tu backup fue creado en otro servidor, puede ser necesario ajustar
  permisos/extensiones antes de restaurar.

---

## Restaurar el backup más reciente (script)

Bash:

```bash
ultimo=$(ls -t data/*.dump 2>/dev/null | head -n1)
if [ -z "$ultimo" ]; then echo "No se encontraron backups"; exit 1; fi
pg_restore --clean --if-exists --verbose --dbname="$DATABASE_URL" "$ultimo"
```

PowerShell:

```powershell
$ultimo = Get-ChildItem ".\data\*.dump" | Sort-Object LastWriteTime -Descending | Select-Object -First 1
if (-not $ultimo) { Write-Error "No se encontraron backups"; exit 1 }
pg_restore --clean --if-exists --verbose --dbname=$env:DATABASE_URL $ultimo.FullName
```

---

## Listar backups disponibles (local)

```powershell
Get-ChildItem ".\data\*.dump" | Select-Object Name, @{N="Tamaño MB";E={[math]::Round($_.Length/1MB,1)}}, LastWriteTime | Format-Table -AutoSize
```

---

## Flujo recomendado antes de operaciones peligrosas

1. Crear un backup con `pg_dump` y guardar el archivo en un lugar seguro.
2. Ejecutar la operación (migración, cambios destructivos).
3. Si es necesario, restaurar con `pg_restore` (ver arriba).

---

## Notas finales

- Este documento asume que tu servicio de base de datos es accesible por red
  (ej. Render). Si la base está detrás de un túnel o en una red privada, ajusta
  la conexión acorde.
- No incluyas contraseñas en repositorios o scripts; usa variables de entorno
  y secretos administrados por la plataforma (Render secrets, GitHub Actions
  secrets, etc.).

