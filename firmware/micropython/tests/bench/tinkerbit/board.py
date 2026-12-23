# A made-up board, only for the tests: the TinkerBit ESP32-S3's chip with other jacks.
# The library can also drive a stepper, an RFID reader, an HC-05 and a 4-channel relay, and it
# knows jacks that share a wire, stop working while WiFi is on, or hold the BOOT pin. The real board
# has none of these, so this one has one of each. Same names as lib/tinkerbit/board.py.

ID = "test-bench"
BOARD = "test bench"
REV = "test-1"
MCU = "ESP32-S3-WROOM-1-N16R8"

I2C_FREQ = 100000

# shares: jacks that use one of its wires, so only one of them can be in use.
# adc2: the jack reads through ADC2, which stops working while WiFi is on.
# strap: a strapping pin, its level at reset changes how the chip boots.
# boot: GPIO 0, holding it LOW at reset enters download mode.
JACKS = {
    "IO": {"kind": "io", "pins": {"sig": 4}, "shares": ("SPI",)},
    "SPI": {"kind": "spi", "pins": {"ss": 5, "rst": 4, "miso": 6, "sck": 7, "mosi": 15}, "shares": ("IO",)},
    "WIFI": {"kind": "io", "pins": {"sig": 11}, "analog": True, "adc2": True},
    "BOOT": {"kind": "io", "pins": {"sig": 0}, "strap": True, "boot": True},
    "DIST": {"kind": "ultra", "pins": {"trig": 16, "echo": 17}},
    "STEP": {"kind": "stepper", "pins": {"in1": 8, "in2": 9, "in3": 10, "in4": 38}},
    "RELAY": {"kind": "motor", "pins": {"a1": 39, "a2": 40, "b1": 41, "b2": 42}, "active_low": True},
    "BUS": {"kind": "i2c", "pins": {"sda": 47, "scl": 48}, "bus": "BUS", "port": 0},
    "BUS1": {"kind": "i2c", "pins": {"sda": 47, "scl": 48}, "bus": "BUS", "port": 0},
    "UART": {"kind": "uart", "pins": {"rx": 44, "tx": 43}, "uart": 0},
    "ESP": {"kind": "onboard", "pins": {}},
}

SAFE_HIGH = ("RELAY",)
SAFE_LOW = ()

USES = {
    "io": ("IO", "IO", ("io",)),
    "led": ("IO", "IO", ("io",)),
    "button": ("IO", "IO", ("io",)),
    "analog": ("WIFI", "WIFI", ("io",)),
    "dht": ("IO", "IO", ("io",)),
    "ultra": ("DIST", "DIST", ("ultra",)),
    "i2c": ("BUS", "BUS or BUS1", ("i2c",)),
    "motor": ("RELAY", "RELAY", ("motor",)),
    "relay4": ("RELAY", "RELAY", ("motor",)),
    "stepper": ("STEP", "STEP", ("stepper",)),
    "spi": ("SPI", "SPI", ("spi",)),
    "uart": ("UART", "UART", ("uart",)),
    "ble": ("ESP", "ESP (built in)", ("onboard",)),
}

PART_PINS = {}

JACK_NAMES = tuple(JACKS)


def jack(name):
    return JACKS.get(name)


def pin(name, role="sig"):
    return JACKS[name]["pins"][role]
