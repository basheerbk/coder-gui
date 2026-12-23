#!/usr/bin/env bash
# Build TinkerBit firmware (Stage B) for the TinkerBit ESP32-S3 (WROOM-1 N16R8):
# MicroPython v1.24.1 on ESP-IDF v5.2.2 (pinned Docker image)
#   + the board (boards/TINKERBIT_S3)
#   + frozen tinkerbit library, ssd1306, our _boot.py (manifest.py)
#   + C modules tbsys (ADC sampler, safe mode) and tbcloud (esp-mqtt) (cmodules/)
#
# Output: build/tinkerbit-stage-b-esp32s3.bin, written at 0x0.
# Needs Docker. On Windows run it from WSL or Git Bash with Docker Desktop.
set -euo pipefail

IDF_IMAGE="espressif/idf:v5.2.2"
MPY_TAG="v1.24.1"

BOARD="TINKERBIT_S3"
BIN="tinkerbit-stage-b-esp32s3.bin"
SIZE="size-esp32s3.txt"

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROTO="$(dirname "$HERE")"
OUT="$HERE/build"
mkdir -p "$OUT"

# MSYS_NO_PATHCONV: Git Bash must not turn the container paths into Windows ones.
MSYS_NO_PATHCONV=1 docker run --rm \
  -v "$PROTO":/proto:ro \
  -v "$OUT":/out \
  -e MPY_TAG="$MPY_TAG" -e BOARD="$BOARD" -e BIN="$BIN" -e SIZE="$SIZE" \
  "$IDF_IMAGE" \
  bash -c '
set -euo pipefail
git clone --depth 1 --branch "$MPY_TAG" https://github.com/micropython/micropython.git /mp
# Not "make submodules": for an ESP32-S3 it checks the TinyUSB files before anything has fetched
# them, stops there without a word, and fetches nothing.
git -C /mp submodule update --init --depth 1 lib/berkeley-db-1.xx lib/micropython-lib lib/tinyusb
make -C /mp/mpy-cross -j"$(nproc)"
cd /mp/ports/esp32
make -j"$(nproc)" BOARD="$BOARD" BOARD_DIR="/proto/firmware/boards/$BOARD" \
  FROZEN_MANIFEST=/proto/firmware/manifest.py \
  USER_C_MODULES=/proto/firmware/cmodules/micropython.cmake
cp "build-$BOARD/firmware.bin" "/out/$BIN"
idf.py -B "build-$BOARD" size > "/out/$SIZE" 2>&1 || true
'

echo "Firmware: $OUT/$BIN (write at 0x0)"
echo "Sizes:    $OUT/$SIZE"
