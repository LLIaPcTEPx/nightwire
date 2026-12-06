#!/usr/bin/env bash
# Cross-platform desktop build is implemented in Node; this is its Bash entrypoint.
set -euo pipefail
cd "$(dirname "$0")/.."
node scripts/build-desktop.mjs
