#!/bin/sh
# Mac: double-click this file. Linux: run ./play-tv.command in a terminal.
cd "$(dirname "$0")" || exit 1
# double-clicked programs do not see everything the terminal does
PATH="$PATH:/usr/local/bin:/opt/homebrew/bin:$HOME/.volta/bin"
if ! command -v node >/dev/null 2>&1; then
  echo
  echo "  This needs Node.js, a free program that is not on this computer yet."
  echo
  echo "  1. Open https://nodejs.org and download the version marked LTS."
  echo "  2. Install it, keeping every option as it is."
  echo "  3. Open play-tv.command again."
  echo
  printf "  Press Enter to close. "; read -r _
  exit 1
fi
exec node play-tv.mjs "$@"
