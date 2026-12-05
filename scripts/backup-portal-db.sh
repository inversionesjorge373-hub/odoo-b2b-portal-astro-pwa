#!/usr/bin/env bash
# ==============================================================================
# Respaldo Automático Diario de PostgreSQL (cw-tecnicos-db) + Envío vía n8n
# ------------------------------------------------------------------------------
# 1. Genera un volcado SQL completo (--clean --if-exists) comprimido en .sql.gz
# 2. Verifica la integridad del archivo gzip resultante
# 3. Conserva localmente los últimos 14 días en /opt/backups/cw-portal
# 4. Envía copia adjunta a n8n (http://127.0.0.1:5678/webhook/cw-backup-portal)
#    para despacharla automáticamente a backups@example.com
# ==============================================================================

set -euo pipefail

PROJECT_DIR="/opt/cableywireless-web"
BACKUP_DIR="/opt/backups/cw-portal"
DB_CONTAINER="cw-tecnicos-db"
DB_USER="cw_portal"
DB_NAME="cw_portal_db"
RETENTION_DAYS=14

# Cargar variables opcionales desde .env (BACKUP_WEBHOOK_SECRET / BACKUP_WEBHOOK_URL)
if [ -f "${PROJECT_DIR}/.env" ]; then
  BACKUP_WEBHOOK_SECRET=$(grep -E '^BACKUP_WEBHOOK_SECRET=' "${PROJECT_DIR}/.env" | tail -n 1 | cut -d '=' -f2- | tr -d '\r"' || true)
  BACKUP_WEBHOOK_URL=$(grep -E '^BACKUP_WEBHOOK_URL=' "${PROJECT_DIR}/.env" | tail -n 1 | cut -d '=' -f2- | tr -d '\r"' || true)
fi

WEBHOOK_URL="${BACKUP_WEBHOOK_URL:-http://127.0.0.1:5678/webhook/cw-backup-portal}"
WEBHOOK_SECRET="${BACKUP_WEBHOOK_SECRET:-}"

mkdir -p "${BACKUP_DIR}"
chmod 700 "${BACKUP_DIR}"

FECHA_ARCHIVO=$(TZ="America/Caracas" date +"%Y-%m-%d_%H%M")
FECHA_HUMANA=$(TZ="America/Caracas" date +"%d/%m/%Y %I:%M %p VET")
FILENAME="cw_portal_db_${FECHA_ARCHIVO}.sql.gz"
FILEPATH="${BACKUP_DIR}/${FILENAME}"

echo "[$(date -Is)] Iniciando respaldo de ${DB_NAME} -> ${FILEPATH}"

# 1. Ejecutar pg_dump dentro del contenedor PostgreSQL y comprimir al máximo
docker exec "${DB_CONTAINER}" pg_dump -U "${DB_USER}" -d "${DB_NAME}" --clean --if-exists --no-owner --no-privileges \
  | gzip -9 > "${FILEPATH}"

# 2. Verificar que el archivo exista, no esté vacío y pase prueba de integridad gzip
if [ ! -s "${FILEPATH}" ]; then
  echo "[ERROR] El archivo de respaldo quedó vacío: ${FILEPATH}" >&2
  rm -f "${FILEPATH}"
  exit 1
fi
gzip -t "${FILEPATH}"

TAMANO_HUMANO=$(du -h "${FILEPATH}" | awk '{print $1}')
echo "[OK] Respaldo local verificado: ${FILENAME} (${TAMANO_HUMANO})"

# 3. Limpiar respaldos locales con más de 14 días de antigüedad
find "${BACKUP_DIR}" -maxdepth 1 -type f -name "cw_portal_db_*.sql.gz" -mtime +"${RETENTION_DAYS}" -delete

# 4. Enviar respaldo a n8n por red local (si BACKUP_WEBHOOK_SECRET está configurado)
if [ -n "${WEBHOOK_SECRET}" ]; then
  TMP_JSON=$(mktemp)
  trap 'rm -f "${TMP_JSON}"' EXIT

  B64_DATA=$(base64 -w 0 "${FILEPATH}")
  cat > "${TMP_JSON}" <<EOF
{
  "token": "${WEBHOOK_SECRET}",
  "filename": "${FILENAME}",
  "fechaVet": "${FECHA_HUMANA}",
  "tamano": "${TAMANO_HUMANO}",
  "recipient": "backups@example.com",
  "fileBase64": "${B64_DATA}"
}
EOF

  if curl -fsS -m 60 -X POST "${WEBHOOK_URL}" \
    -H "Content-Type: application/json" \
    --data-binary "@${TMP_JSON}" >/dev/null; then
    echo "[OK] Respaldo enviado a n8n para despacho por correo a backups@example.com"
  else
    echo "[WARN] El respaldo local se guardó bien, pero falló el envío al webhook de n8n (${WEBHOOK_URL})." >&2
  fi
else
  echo "[INFO] BACKUP_WEBHOOK_SECRET no definido en .env; se omitió el envío a n8n."
fi
