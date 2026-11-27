#!/usr/bin/env sh
set -eu

: "${RENEWED_LINEAGE:?RENEWED_LINEAGE is required}"

cp "${RENEWED_LINEAGE}/fullchain.pem" /etc/nginx/certs/fullchain.pem
cp "${RENEWED_LINEAGE}/privkey.pem" /etc/nginx/certs/privkey.pem
