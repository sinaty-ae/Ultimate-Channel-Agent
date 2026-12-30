#!/bin/sh
set -eu
cd "$(dirname "$0")"
case "${1:-}" in
  --check) exec python3 -B tests/check_portable.py ;;
  --demo) shift; exec python3 -B uca.py demo "$@" ;;
  *) exec python3 -B uca.py serve "$@" ;;
esac
