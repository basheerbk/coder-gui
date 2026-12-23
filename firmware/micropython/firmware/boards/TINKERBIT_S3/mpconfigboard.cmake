# TinkerBit ESP32-S3 board: ESP32-S3-WROOM-1 N16R8 (16 MB flash, 8 MB octal PSRAM).
# ESP32_GENERIC_S3 of MicroPython v1.24.1 with the SPIRAM_OCT variant folded in. The boards/
# paths are inside ports/esp32.
set(IDF_TARGET esp32s3)

# boards/sdkconfig.usb is left out on purpose: this board talks through the chip's own USB
# Serial/JTAG, not TinyUSB (see mpconfigboard.h).
set(SDKCONFIG_DEFAULTS
    boards/sdkconfig.base
    ${SDKCONFIG_IDF_VERSION_SPECIFIC}
    boards/sdkconfig.ble
    boards/sdkconfig.spiram_sx
    boards/sdkconfig.240mhz
    boards/sdkconfig.spiram_oct
    ${MICROPY_BOARD_DIR}/sdkconfig.board
)
