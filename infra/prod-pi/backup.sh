#!/bin/sh
set -eu
root="$(CDPATH= cd -- "$(dirname "$0")/../.." && pwd)"
env_file="${CPY_ENV_FILE:-/etc/stacks/controlpyme.env}"
backup_dir="${CPY_BACKUP_DIR:-/var/backups/controlpyme}"
stamp="$(date -u +%Y%m%dT%H%M%SZ)"
mkdir -p "$backup_dir"
compose() {
  docker compose --env-file "$env_file" -f "$root/infra/prod-pi/compose.prod.yaml" "$@"
}
compose exec -T postgres pg_dump -U controlpyme -d controlpyme | gzip -c >"$backup_dir/postgres-$stamp.sql.gz"
compose exec -T api tar -C /var/lib/controlpyme/document-blobs -czf - . >"$backup_dir/document-blobs-$stamp.tar.gz"
printf 'backup_ok %s\n' "$stamp"
