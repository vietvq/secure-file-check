#!/usr/bin/env bash
set -euo pipefail

FOLDER=${1:-uploads}
OUTDIR=${2:-./scan-output}
PARALLEL=${3:-4}

mkdir -p "$OUTDIR"
TIMESTAMP=$(date -u +%Y%m%dT%H%M%SZ)
RESULTS="$OUTDIR/results-$TIMESTAMP.json"
LOG="$OUTDIR/scan-$TIMESTAMP.log"

echo "Scanning folder: $FOLDER"
echo "Results -> $RESULTS"
echo "Audit log -> $LOG"

node ./bin/cli.js --folder="$FOLDER" --json --log="$LOG" --parallel="$PARALLEL" > "$RESULTS"

echo "Done"
