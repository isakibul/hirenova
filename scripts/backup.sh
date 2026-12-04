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

# 2. MinIO resume data backup (uses host docker cp + gzip; works even on distroless MinIO images)
MINIO_FILE="$BACKUP_DIR/minio-resumes-${STAMP}.tar.gz"
if docker ps --format '{{.Names}}' | grep -qx "$MINIO_CONTAINER"; then
  if docker cp "${MINIO_CONTAINER}:/data" - | gzip > "$MINIO_FILE"; then
    chmod 600 "$MINIO_FILE"
    echo "  -> MinIO backup saved: $MINIO_FILE ($(du -h "$MINIO_FILE" | cut -f1))"
  else
    rm -f "$MINIO_FILE"
    echo "  -> WARNING: MinIO backup failed; continuing with MongoDB backup sync."
  fi
else
  echo "  -> MinIO container ($MINIO_CONTAINER) not running; skipped."
fi

# 3. Prune old local backups
find "$BACKUP_DIR" -type f \( -name "mongo-*.archive.gz" -o -name "minio-*.tar.gz" \) -mtime "+$RETENTION_DAYS" -delete

# 4. Sync to offsite Cloudflare R2 (if rclone + r2 remote configured)
R2_REMOTE="${R2_REMOTE:-r2:hirenova-backup}"
if command -v rclone >/dev/null 2>&1 && rclone listremotes 2>/dev/null | grep -qx "${R2_REMOTE%%:*}:"; then
  echo "  -> Syncing backups to offsite remote: $R2_REMOTE"
  rclone sync "$BACKUP_DIR" "$R2_REMOTE"
  echo "  -> Offsite R2 sync complete."
else
  echo "  -> Offsite R2 sync skipped (rclone or remote '${R2_REMOTE%%:*}' not configured)."
fi

echo "[$(date -u +%FT%TZ)] Backup complete (retention: ${RETENTION_DAYS} days)."
