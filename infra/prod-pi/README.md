# ControlPyme en Raspberry Pi 4B

Stack de produccion para una Raspberry Pi 4B de 8 GB (`linux/arm64`). Cloudflare Tunnel termina TLS y habla con Caddy en `127.0.0.1:8080`. Caddy sirve la web y hace de proxy hacia la API en la red Docker `controlpyme`. Nada se publica hacia la LAN salvo ese bind local. El bot de Telegram usa long polling: no necesita puerto de entrada.

El checkout vive en `/srv/stacks/controlpyme`. La configuracion vive en `/etc/stacks/controlpyme.env` y los secretos en archivos dentro de `/etc/stacks/controlpyme-secrets/`, ambos fuera del repositorio. Partir de `infra/prod-pi/.env.example`.

## Secretos

```sh
sudo install -d -m 0750 -o root -g 1000 /etc/stacks/controlpyme-secrets
# Pegar cada valor sin salto de linea extra. 1000 es el uid/gid de node en la imagen de la API.
sudo sh -c 'umask 027; cat > /etc/stacks/controlpyme-secrets/telegram_bot_token'
sudo sh -c 'umask 027; cat > /etc/stacks/controlpyme-secrets/openai_api_key'
sudo chown root:1000 /etc/stacks/controlpyme-secrets/*
sudo chmod 0640 /etc/stacks/controlpyme-secrets/* /etc/stacks/controlpyme.env
```

El directorio se monta read-only en la API como `/run/secrets/controlpyme`.

| Variable                      | Valor en la Pi                                |
| ----------------------------- | --------------------------------------------- |
| `CPY_TELEGRAM_BOT_USERNAME`   | `trazzometrics_bot`                           |
| `CPY_TELEGRAM_BOT_TOKEN_FILE` | `/run/secrets/controlpyme/telegram_bot_token` |
| `CPY_AI_BASE_URL`             | `https://api.openai.com/v1` (default)         |
| `CPY_AI_MODEL`                | `gpt-4o-mini` (default, con vision)           |
| `CPY_AI_API_KEY_FILE`         | `/run/secrets/controlpyme/openai_api_key`     |
| `CPY_PUBLIC_WEB_URL`          | `https://controlpyme.wooshco.com`             |

Si una variable `*_FILE` apunta a un archivo que no existe o esta vacio, la API no arranca: dejar la variable vacia para apagar esa integracion. Sin key de OpenAI, las fotos se resuelven con el caption, regex y botones. Los PDF AFIP/ARCA siempre se leen con el parser local y nunca se envian a OpenAI.

## Arranque

```sh
cd /srv/stacks/controlpyme
docker compose --env-file /etc/stacks/controlpyme.env -f infra/prod-pi/compose.prod.yaml up -d --build
```

Postgres 18 guarda los datos en el volumen `postgres_data`. Los comprobantes van al volumen `document_blobs`, montado en `/var/lib/controlpyme/document-blobs`.

## Migracion y primer administrador

La API usa el rol `controlpyme_runtime`. Estos comandos se corren una vez, con el usuario dueno de la base, y se pueden repetir.

```sh
docker compose --env-file /etc/stacks/controlpyme.env -f infra/prod-pi/compose.prod.yaml up -d postgres
docker compose --env-file /etc/stacks/controlpyme.env -f infra/prod-pi/compose.prod.yaml run --rm api \
  pnpm persistence:migrate:prod
docker compose --env-file /etc/stacks/controlpyme.env -f infra/prod-pi/compose.prod.yaml run --rm api \
  pnpm persistence:bootstrap:prod
```

`migrate:prod` aplica los SQL de Drizzle (`0000`-`0031`), crea el rol runtime y fija su clave con `set_config` y `format(%L)`. Imprime `persistence_migrate_prod_ok postgres=18.x`. `bootstrap:prod` crea el workspace y el usuario `ADMIN` si todavia no existen. No enciende `CPY_LOCAL_DEV_AUTH`.

Variables de bootstrap: `CPY_BOOTSTRAP_WORKSPACE_NAME`, `CPY_BOOTSTRAP_WORKOS_ORG_ID`, `CPY_BOOTSTRAP_ADMIN_WORKOS_USER_ID`, `CPY_BOOTSTRAP_ADMIN_EMAIL`, `CPY_BOOTSTRAP_ADMIN_NAME`.

## Verificacion

```sh
curl -fsS http://127.0.0.1:8080/health
curl -fsS http://127.0.0.1:8080/ready
docker compose --env-file /etc/stacks/controlpyme.env -f infra/prod-pi/compose.prod.yaml logs --tail=50 api
```

Caddy manda a la API todo lo que empieza con `/auth`, `/api`, `/health`, `/ready`, `/catalog`, `/sales`, `/expenses` (incluye `/expenses/fixed-templates`), `/treasury`, `/commissions`, `/checks`, `/documents`, `/messaging`, `/dashboard` (incluye `/dashboard/month-end`) y `/access`. El resto es la SPA. `tests/infra/prod-pi-caddy.test.ts` falla si un controller nuevo queda afuera.

## Copias

`infra/prod-pi/backup.sh` escribe un `pg_dump -Fc` (verificado con `pg_restore --list`) y un archivo de los comprobantes en `CPY_BACKUP_DIR` (por defecto `/var/backups/controlpyme`), y borra copias de mas de `CPY_BACKUP_RETENTION_DAYS` dias (14 por defecto). Cron sugerido:

```sh
15 3 * * * /srv/stacks/controlpyme/infra/prod-pi/backup.sh >>/var/log/controlpyme-backup.log 2>&1
```

Restaurar: `docker compose ... exec -T postgres pg_restore -U controlpyme -d controlpyme --clean --if-exists < postgres-AAAAMMDDTHHMMSSZ.dump`.

## Limites

Postgres 1536 MB y 1 CPU, API 768 MB y 1 CPU, Caddy 128 MB y 0.25 CPU. Logs con rotacion `max-size: 10m` y `max-file: 3`. Reinicio `unless-stopped`.
