#!/bin/sh
set -eu
blob_dir="${CPY_DOCUMENT_BLOB_DIR:-/var/lib/controlpyme/document-blobs}"
mkdir -p "$blob_dir"
chown -R node:node "$blob_dir"
exec runuser -u node -- "$@"
