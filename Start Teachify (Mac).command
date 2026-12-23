#!/bin/sh
# Double-click to start Teachify. Keep this window open while teaching.
cd "$(dirname "$0")" || exit 1
if command -v python3 >/dev/null 2>&1; then
  python3 serve.py --open
else
  echo "Teachify needs Python 3, which is free: https://www.python.org/downloads/"
fi
printf "\nPress Enter to close. "
read -r _
