# Backup y Restauración de la Base de Datos

Guía de referencia para crear copias de seguridad y restaurar `bolsa_db`
usando `pg_dump` / `pg_restore` directamente dentro del contenedor Docker.

Los archivos de backup se guardan en la carpeta `data/` del proyecto,
que está montada como `/files` dentro del contenedor `etl_financiero_db`.

---

## Credenciales del proyecto

| Parámetro         | Valor              |
|-------------------|--------------------|
| Contenedor        | `etl_financiero_db`|
| Usuario           | `postgres`         |
| Base de datos     | `bolsa_db`         |
| Contraseña        | `postgres` (`.env`)|
| Carpeta de backup | `./data/`          |

---

## Crear un backup

Formato comprimido custom (`-F c`) — el más eficiente para restaurar
con `pg_restore`. El nombre incluye fecha y hora automáticamente.

```powershell
docker exec -e PGPASSWORD=postgres etl_financiero_db pg_dump -U postgres -d bolsa_db -F c --verbose -f /files/backup_$(Get-Date -Format "yyyyMMdd_HHmmss").dump
```

El archivo queda en `data/backup_YYYYMMDD_HHMMSS.dump`.

### Script rápido (copia con un clic)

```powershell
# Guarda el nombre del archivo para usarlo justo después si necesitas
$backup = "backup_$(Get-Date -Format 'yyyyMMdd_HHmmss').dump"
docker exec -e PGPASSWORD=postgres etl_financiero_db pg_dump -U postgres -d bolsa_db -F c --verbose -f /files/$backup
Write-Host "Backup guardado en: data\$backup"
```

---

## Restaurar un backup

> ⚠ `--clean --if-exists` elimina y recrea todos los objetos antes de
> restaurar. Los datos actuales en `bolsa_db` se sobreescriben.

Reemplaza `backup_YYYYMMDD_HHMMSS.dump` con el nombre real del archivo:

```powershell
docker exec -e PGPASSWORD=postgres etl_financiero_db pg_restore -U postgres -d bolsa_db --clean --if-exists -v /files/backup_20260321_174738.dump
```

### Restaurar el backup más reciente automáticamente

```powershell
# Obtiene el archivo .dump más reciente de la carpeta data/
$ultimo = Get-ChildItem ".\data\*.dump" | Sort-Object LastWriteTime -Descending | Select-Object -First 1
docker exec -e PGPASSWORD=postgres etl_financiero_db pg_restore -U postgres -d bolsa_db --clean --if-exists -v /files/$($ultimo.Name)
Write-Host "Restaurado desde: $($ultimo.Name)"
```

---

## Listar backups disponibles

```powershell
Get-ChildItem ".\data\*.dump" | Select-Object Name, @{N="Tamaño MB";E={[math]::Round($_.Length/1MB,1)}}, LastWriteTime | Format-Table -AutoSize
```

---

## Flujo recomendado antes de operaciones peligrosas

```powershell
# 1. Hacer backup ANTES de cualquier cambio destructivo
docker exec -e PGPASSWORD=postgres etl_financiero_db pg_dump -U postgres -d bolsa_db -F c --verbose -f /files/backup_$(Get-Date -Format "yyyyMMdd_HHmmss").dump

# 2. Ejecutar la operación (ej: npm run db:migrate-volume)
npm run db:migrate-volume

# 3. Si algo sale mal, restaurar:
# docker exec -e PGPASSWORD=postgres etl_financiero_db pg_restore -U postgres -d bolsa_db --clean --if-exists -v /files/backup_YYYYMMDD_HHMMSS.dump
```

---

## Notas

- Los backups en formato custom (`.dump`) **no son legibles como texto** —
  se deben restaurar con `pg_restore`, no con `psql`.
- Para exportar como SQL plano (legible): cambiar `-F c` por `-F p` y
  la extensión a `.sql`. La restauración sería con `psql` en lugar de `pg_restore`.
- El directorio `data/` está en `.gitignore` para no subir los dumps al repo.
