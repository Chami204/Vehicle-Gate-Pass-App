#!/bin/bash
set -eu
cd "$(dirname "$0")/.."
if [ ! -d driver-server/node_modules ]; then npm install --prefix driver-server; fi
npx expo export --platform web
read -rp 'Session pooler host (host only): ' PGHOST
read -rp 'Session pooler user (postgres.projectref): ' PGUSER
read -rsp 'Database password (hidden): ' PGPASSWORD
echo
export PGHOST PGUSER PGPASSWORD PGPORT=5432
if test -f "$HOME/supabase-root.crt"; then export PGROOT="$HOME/supabase-root.crt"; fi
exec node driver-server/server.mjs
