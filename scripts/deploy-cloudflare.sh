#!/usr/bin/env bash
set -euo pipefail

root_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
worker_dir="$root_dir/worker"
wrangler="$worker_dir/node_modules/.bin/wrangler"

: "${D1_DATABASE:?Informe D1_DATABASE com o nome do banco configurado no Worker}"
: "${PAGES_PROJECT:?Informe PAGES_PROJECT com o nome do projeto Pages}"
: "${VITE_API_BASE_URL:?Informe VITE_API_BASE_URL com a origem HTTPS do Worker}"
: "${VITE_PUBLIC_APP_URL:?Informe VITE_PUBLIC_APP_URL com a origem HTTPS do Pages}"
: "${VITE_BILLING_ENABLED:=false}"

[[ "$VITE_API_BASE_URL" =~ ^https://[a-zA-Z0-9.-]+(:[0-9]+)?/?$ ]] || { printf '%s\n' 'VITE_API_BASE_URL deve ser uma origem HTTPS sem caminho.' >&2; exit 1; }
[[ "$VITE_PUBLIC_APP_URL" =~ ^https://[a-zA-Z0-9.-]+(:[0-9]+)?/?$ ]] || { printf '%s\n' 'VITE_PUBLIC_APP_URL deve ser uma origem HTTPS sem caminho.' >&2; exit 1; }
[[ "$VITE_BILLING_ENABLED" == false ]] || { printf '%s\n' 'O deploy beta exige VITE_BILLING_ENABLED=false.' >&2; exit 1; }
[[ -x "$wrangler" && -f "$worker_dir/wrangler.toml" && -d "$worker_dir/migrations" ]] || { printf '%s\n' 'Worker, Wrangler ou migrations indisponíveis. Conclua a configuração antes de publicar.' >&2; exit 1; }
command -v curl >/dev/null
command -v timeout >/dev/null
export VITE_API_BASE_URL VITE_PUBLIC_APP_URL VITE_BILLING_ENABLED

cd "$worker_dir"
auth_status="$(timeout 60 "$wrangler" whoami)"
printf '%s\n' "$auth_status"
[[ "$auth_status" != *'not authenticated'* && "$auth_status" != *'not logged in'* ]] || { printf '%s\n' 'Entre na Cloudflare com wrangler login.' >&2; exit 1; }
cd "$root_dir"
npm run build -- --base=/
cd "$worker_dir"
timeout 900 "$wrangler" d1 migrations apply "$D1_DATABASE" --remote
timeout 900 "$wrangler" deploy
cd "$root_dir"
timeout 900 "$wrangler" pages deploy dist --project-name "$PAGES_PROJECT" --branch main
curl --fail --show-error --silent --connect-timeout 10 --max-time 30 "${VITE_API_BASE_URL%/}/api/health"
printf '\n%s\n' 'Deploy finalizado. Confira o site e o login no navegador.'
