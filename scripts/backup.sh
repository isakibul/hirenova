#!/usr/bin/env bash
set -euo pipefail

# Automated daily backup for HireNova MongoDB + MinIO resume storage.
# Example VPS cron (runs daily at 03:00):
#   0 3 * * * /var/www/hirenova/current/scripts/backup.sh >> /var/log/hirenova-backup.log 2>&1

BACKUP_DIR="${BACKUP_DIR:-/var/backups/hirenova}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
MONGO_CONTAINER="${MONGO_CONTAINER:-hirenova-mongo}"
MINIO_CONTAINER="${MINIO_CONTAINER:-hirenova-minio}"
DB_NAME="${DB_NAME:-hirenova}"
STAMP="$(date -u +%Y%m%d-%H%M%S)"

mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"

echo "[$(date -u +%FT%TZ)] Starting HireNova backup ($STAMP)..."

# 1. MongoDB compressed archive backup
MONGO_FILE="$BACKUP_DIR/mongo-${DB_NAME}-${STAMP}.archive.gz"
docker exec "$MONGO_CONTAINER" mongodump --db "$DB_NAME" --archive --gzip > "$MONGO_FILE"
chmod 600 "$MONGO_FILE"
echo "  -> MongoDB backup saved: $MONGO_FILE ($(du -h "$MONGO_FILE" | cut -f1))"

# 2. MinIO resume data backup (tar directly from container /data)
MINIO_FILE="$BACKUP_DIR/minio-resumes-${STAMP}.tar.gz"
if docker ps --format '{{.Names}}' | grep -qx "$MINIO_CONTAINER"; then
  docker exec "$MINIO_CONTAINER" tar -czf - -C /data . > "$MINIO_FILE"
  chmod 600 "$MINIO_FILE"
  echo "  -> MinIO backup saved: $MINIO_FILE ($(du -h "$MINIO_FILE" | cut -f1))"
else
  echo "  -> MinIO container ($MINIO_CONTAINER) not running; skipped."
fi

# 3. Prune old backups
find "$BACKUP_DIR" -type f \( -name "mongo-*.archive.gz" -o -name "minio-*.tar.gz" \) -mtime "+$RETENTION_DAYS" -delete
echo "[$(date -u +%FT%TZ)] Backup complete (retention: ${RETENTION_DAYS} days)."
