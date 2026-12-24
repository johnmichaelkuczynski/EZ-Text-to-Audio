#!/usr/bin/env bash
# Production build: bundle the server and install the Python packages for file upload.
set -euo pipefail
cd "$(dirname "$0")/../.."
pnpm --filter @workspace/api-server run build
export UV_PROJECT_ENVIRONMENT="$PWD/.pythonlibs"
uv sync --frozen
