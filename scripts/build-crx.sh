#!/usr/bin/env bash
set -euo pipefail
umask 077

project_root="$(cd "$(dirname "$0")/.." && pwd)"
chrome_bin="${CHROME_BIN:-}"
if [[ -z "$chrome_bin" ]]; then
  if [[ -x '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' ]]; then
    chrome_bin='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
  else
    for candidate in google-chrome google-chrome-stable chromium chromium-browser; do
      if command -v "$candidate" >/dev/null 2>&1; then
        chrome_bin="$(command -v "$candidate")"
        break
      fi
    done
  fi
fi
if [[ -z "$chrome_bin" || ! -x "$chrome_bin" ]]; then
  echo 'Chrome/Chromium tidak ditemukan. Atur CHROME_BIN ke lokasi executable.' >&2
  exit 1
fi

version="$(node -e 'const fs = require("node:fs"); const m = JSON.parse(fs.readFileSync(process.argv[1], "utf8")); if (!/^\d+(\.\d+){0,3}$/.test(m.version)) process.exit(1); console.log(m.version)' "$project_root/extension/manifest.json")"
mkdir -p "$project_root/.build/keys" "$project_root/dist"
stage="$(mktemp -d "$project_root/.build/crx.XXXXXX")"
trap 'rm -rf "$stage"' EXIT
node "$project_root/scripts/stage-extension.mjs" "$stage/extension"
# Kunci dan data profile sementara berada DI LUAR folder extension.
key_path="$project_root/.build/keys/catatan-ujianku.pem"
args=(
  --headless=new --disable-gpu --no-first-run --no-default-browser-check
  --disable-background-networking
  "--user-data-dir=$stage/profile"
  "--pack-extension=$stage/extension"
)
if [[ -f "$key_path" ]]; then
  args+=("--pack-extension-key=$key_path")
fi
"$chrome_bin" "${args[@]}" >"$stage/chrome.log" 2>&1 || {
  cat "$stage/chrome.log" >&2
  exit 1
}
if [[ ! -s "$stage/extension.crx" ]]; then
  cat "$stage/chrome.log" >&2
  echo 'Chrome tidak menghasilkan paket CRX.' >&2
  exit 1
fi
if [[ ! -f "$key_path" ]]; then
  mv "$stage/extension.pem" "$key_path"
fi
chmod 600 "$key_path"
artifact="$project_root/dist/catatan-ujianku-$version.crx"
cp "$stage/extension.crx" "$artifact"
chmod 644 "$artifact"
printf 'Paket CRX: %s\n' "$artifact"
printf 'Kunci penandatanganan disimpan lokal di .build/keys/ (tidak masuk paket).\n'
