#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
ruff check scripts tests
for file in src/*.js; do node --check "$file"; done
python3 scripts/build.py
uv run --no-project --isolated --with pytest pytest -q tests
