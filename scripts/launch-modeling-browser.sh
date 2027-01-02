#!/usr/bin/env bash
set -euo pipefail
# Match the already-working Remotion Linux multiprocess/SWANGLE setup.
# The wrapper changes only Chromium process/GPU launch options, not WebGL,
# the model, any pixels/criteria or the actual live test.
: "${WASAT_CONTROL_BROWSER_BINARY:?set path to the verified Chrome headless shell}"
args=()
for arg in "$@"; do
  case "$arg" in
    --single-process) ;;
    --headless=new) args+=(--headless=old) ;;
    *) args+=("$arg") ;;
  esac
done
exec "$WASAT_CONTROL_BROWSER_BINARY" --disable-setuid-sandbox --no-proxy-server \
  --ignore-gpu-blocklist --enable-features=NetworkService,NetworkServiceInProcess,CanvasDrawElement "${args[@]}"
