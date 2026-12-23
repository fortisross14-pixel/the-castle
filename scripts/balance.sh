#!/bin/sh
# Every row in its own process, so the whole table takes seconds. Usage: scripts/balance.sh 20 "hpK=0.1,breath=20"
cd "$(dirname "$0")/.."
printf '%s\n' 'novice, no stars' 'average, no stars' 'skilled, no stars' 'average, half stars' 'novice, all stars' 'average, all stars' 'skilled, all stars' 'average, all, rime' 'average, all, volt' 'skilled, all, dread 4' 'skilled, all, dread 8' meta |
  T="$2" xargs -P 4 -I{} env ROW={} node scripts/balance.ts "${1:-20}" | sort
