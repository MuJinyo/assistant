#!/bin/sh
set -eu

snippet=/srv/config/zhushou/Caddyfile
previous=/srv/config/zhushou/Caddyfile.previous
host_config=/etc/caddy/Caddyfile
backup=$(mktemp /srv/config/zhushou/Caddyfile.host.XXXXXX)
cp "$host_config" "$backup"
had_import=false
if grep -Fqx "import $snippet" "$host_config"; then
  had_import=true
fi

rollback() {
  cp "$backup" "$host_config"
  if [ -f "$previous" ]; then
    cp "$previous" "$snippet"
  elif [ "$had_import" = false ]; then
    rm -f "$snippet"
  fi
  systemctl reload caddy || true
}

if [ "$had_import" = false ]; then
  printf '\nimport %s\n' "$snippet" >> "$host_config"
fi

if ! caddy validate --config "$host_config" || ! systemctl reload caddy; then
  rollback
  rm -f "$backup"
  exit 1
fi

rm -f "$backup" "$previous"
