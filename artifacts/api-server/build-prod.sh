#!/usr/bin/env bash
# Production build: bundle the server, install Python packages, download the voice model.
set -euo pipefail
cd "$(dirname "$0")/../.."
pnpm --filter @workspace/api-server run build
export UV_PROJECT_ENVIRONMENT="$PWD/.pythonlibs"
uv sync --frozen
HF_HOME="$PWD/.hf-cache" .pythonlibs/bin/python artifacts/api-server/python/worker.py --prefetch "$PWD/.hf-cache/samples" \
  af_heart af_bella af_nicole bf_emma af_alloy af_aoede af_jessica af_kore af_nova af_river af_sarah af_sky bf_alice bf_isabella bf_lily \
  am_michael am_fenrir am_puck bm_george am_adam am_echo am_eric am_liam am_onyx am_santa bm_daniel bm_fable bm_lewis
