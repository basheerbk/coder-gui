#define MICROPY_HW_BOARD_NAME               "TinkerBit ESP32-S3"
#define MICROPY_HW_MCU_NAME                 "ESP32S3"

// USB goes straight to the chip (GPIO 19/20), there is no USB-serial chip. With TinyUSB off,
// the port uses the built-in USB Serial/JTAG for the REPL. It keeps the same USB identity
// (303A:1001) while a program runs and while flashing, and RTS resets the board like the
// reset circuit on the Maker ESP32 does.
#define MICROPY_HW_ENABLE_USBDEV            (0)

// Jack I2C1.
#define MICROPY_HW_I2C0_SCL                 (9)
#define MICROPY_HW_I2C0_SDA                 (8)
