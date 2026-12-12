#!/bin/sh
# Copia de Postgres 18 (formato custom de pg_dump, verificado con pg_restore --list)
# y de los comprobantes. Pensado para cron diario en la Raspberry Pi.
set -eu
umask 077
root="$(CDPATH= cd -- "$(dirname "$0")/../.." && pwd)"
env_file="${CPY_ENV_FILE:-/etc/stacks/controlpyme.env}"
backup_dir="${CPY_BACKUP_DIR:-/var/backups/controlpyme}"
retention_days="${CPY_BACKUP_RETENTION_DAYS:-14}"
stamp="$(date -u +%Y%m%dT%H%M%SZ)"
mkdir -p "$backup_dir"
compose() {
  docker compose --env-file "$env_file" -f "$root/infra/prod-pi/compose.prod.yaml" "$@"
}
db_file="$backup_dir/postgres-$stamp.dump"
blobs_file="$backup_dir/document-blobs-$stamp.tar.gz"
cleanup_partial() {
  rm -f "$db_file.partial" "$blobs_file.partial"
}
trap cleanup_partial EXIT

compose exec -T postgres pg_dump -U controlpyme -d controlpyme -Fc -Z 6 >"$db_file.partial"
# Un dump truncado o vacio falla aca y no reemplaza nada.
compose exec -T postgres pg_restore --list <"$db_file.partial" >/dev/null
mv "$db_file.partial" "$db_file"

compose exec -T api tar -C /var/lib/controlpyme/document-blobs -czf - . >"$blobs_file.partial"
gzip -t "$blobs_file.partial"
mv "$blobs_file.partial" "$blobs_file"

case "$retention_days" in
  '' | *[!0-9]*) ;;
  *) find "$backup_dir" -maxdepth 1 -type f \( -name 'postgres-*.dump' -o -name 'postgres-*.sql.gz' -o -name 'document-blobs-*.tar.gz' \) -mtime +"$retention_days" -delete ;;
esac
printf 'backup_ok %s\n' "$stamp"
