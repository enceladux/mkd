#!/usr/bin/env bash
set -euo pipefail

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$PROJECT_DIR"

if [[ ! -d .venv ]]; then
  python3 -m venv .venv
fi

if ! .venv/bin/python -c 'import fastapi, httpx, markitdown, pytesseract, uvicorn' 2>/dev/null; then
  .venv/bin/python -m pip install -r requirements.txt
fi

.venv/bin/uvicorn backend.app:app --host 127.0.0.1 --port 8788 &
API_PID=$!
trap 'kill "$API_PID" 2>/dev/null || true' EXIT INT TERM

pnpm run dev
