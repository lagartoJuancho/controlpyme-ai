# ControlPyme en Raspberry Pi 4B

Stack de produccion para una Raspberry Pi 4B de 8 GB (`linux/arm64`). Cloudflare Tunnel termina TLS y habla con Caddy en `127.0.0.1:8080`. Caddy sirve la web y hace de proxy hacia la API en la red Docker `controlpyme`. Nada se publica hacia la LAN salvo ese bind local.

El checkout vive en `/srv/stacks/controlpyme`. Los secretos viven en `/etc/stacks/controlpyme.env`, fuera del repositorio. Partir de `infra/prod-pi/.env.example`.

## Arranque

```sh
cd /srv/stacks/controlpyme
docker compose --env-file /etc/stacks/controlpyme.env -f infra/prod-pi/compose.prod.yaml up -d --build
```

Postgres 18 guarda los datos en el volumen `postgres_data`. Los comprobantes van al volumen `document_blobs`, montado en `/var/lib/controlpyme/document-blobs`.

## Migracion y primer administrador

La API usa el rol `controlpyme_runtime`. Estos comandos se corren una vez, con el usuario dueno de la base, y se pueden repetir.

```sh
docker compose --env-file /etc/stacks/controlpyme.env -f infra/prod-pi/compose.prod.yaml run --rm api \
  pnpm persistence:migrate:prod
docker compose --env-file /etc/stacks/controlpyme.env -f infra/prod-pi/compose.prod.yaml run --rm api \
  pnpm persistence:bootstrap:prod
```

`migrate:prod` aplica los SQL de Drizzle, crea el rol runtime y fija su clave con `set_config` y `format(%L)`. `bootstrap:prod` crea el workspace y el usuario `ADMIN` si todavia no existen. No enciende `CPY_LOCAL_DEV_AUTH`.

Variables de bootstrap: `CPY_BOOTSTRAP_WORKSPACE_NAME`, `CPY_BOOTSTRAP_WORKOS_ORG_ID`, `CPY_BOOTSTRAP_ADMIN_WORKOS_USER_ID`, `CPY_BOOTSTRAP_ADMIN_EMAIL`, `CPY_BOOTSTRAP_ADMIN_NAME`.

## Copias

`infra/prod-pi/backup.sh` escribe un `pg_dump` comprimido y un archivo de los comprobantes en `CPY_BACKUP_DIR` (por defecto `/var/backups/controlpyme`).

## Limites

Postgres 1536 MB y 1 CPU, API 768 MB y 1 CPU, Caddy 128 MB y 0.25 CPU. Logs con rotacion `max-size: 10m` y `max-file: 3`. Reinicio `unless-stopped`.
