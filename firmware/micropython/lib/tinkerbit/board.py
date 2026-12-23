# TinkerBit ESP32-S3 board: the only file that knows its GPIO numbers.
# Source of truth: Schematic_tinkerbit_2026-12-23.pdf, see docs/ESP32_S3_PLAN.md.

ID = "tinkerbit-s3"
BOARD = "TinkerBit ESP32-S3"
REV = "s3-1"
MCU = "ESP32-S3-WROOM-1-N16R8"

# The board pulls SDA and SCL up to about 4.7 V and the modules pull them back down, so the
# edges are slow: stay at 100 kHz.
I2C_FREQ = 100000

# kind: what the jack can carry.
#   io      two signal wires, sig on RJ11 pin 3 and sig2 on pin 4. trig and echo are the same
#           wires under the names the distance sensor uses. 10k pull-downs on the board.
#   analog  analog sensors only: the 1k + 100nF filter is too slow for anything else
#   i2c     two separate buses
#   mic     I2S microphone
#   amp     I2S speaker
#   motor   DRV8833. The module's pins are interleaved: 3 A1, 4 B1, 5 A2, 6 B2
#   led, button, onboard   parts on the board itself, no wire
# A1 and A2 are on ADC1, so they keep working while WiFi is on. No jack uses a strapping pin.
JACKS = {
    "I2C1": {"kind": "i2c", "pins": {"sda": 8, "scl": 9}, "bus": "I2C1", "port": 0},
    "I2C2": {"kind": "i2c", "pins": {"sda": 41, "scl": 42}, "bus": "I2C2", "port": 1},
    "D1": {"kind": "io", "pins": {"sig": 17, "sig2": 18, "trig": 17, "echo": 18}},
    "D2": {"kind": "io", "pins": {"sig": 14, "sig2": 21, "trig": 14, "echo": 21}},
    "D3": {"kind": "io", "pins": {"sig": 39, "sig2": 40, "trig": 39, "echo": 40}},
    "A1": {"kind": "analog", "pins": {"sig": 1}, "analog": True},
    "A2": {"kind": "analog", "pins": {"sig": 2}, "analog": True},
    "MIC": {"kind": "mic", "pins": {"sck": 4, "ws": 5, "sd": 6}},
    "AMP": {"kind": "amp", "pins": {"bclk": 15, "lrc": 16, "din": 7}},
    "MD": {"kind": "motor", "pins": {"a1": 10, "b1": 11, "a2": 12, "b2": 13}},
    "USR": {"kind": "led", "pins": {"sig": 47}},
    "NET": {"kind": "led", "pins": {"sig": 48}},
    "BTN": {"kind": "button", "pins": {"sig": 0}},
    "ESP": {"kind": "onboard", "pins": {}},
}

# Jacks whose pins are driven HIGH at begin() and stop_all() (none on this board), and LOW.
SAFE_HIGH = ()
# LOW on every DRV8833 input lets the motors coast to a stop.
SAFE_LOW = ("MD",)

# Where each sort of part goes: the jack used when a program names none, the words for error
# messages, and the jack kinds that fit. A sort that is missing here does not work with this board:
# the 4-channel relay (active-low), stepper, RFID and HC-05. A push button module is left out too:
# the 10k pull-down on the D jacks would make it read as pressed all the time.
_D = "D1, D2 or D3"
USES = {
    "io": ("D1", _D, ("io",)),
    "led": ("USR", "USR (the light on the board), " + _D, ("led", "io")),
    "button": ("BTN", "BTN (the BOOT button on the board)", ("button",)),
    "analog": ("A1", "A1 or A2", ("analog",)),
    "dht": ("D1", _D, ("io",)),
    "ultra": ("D1", _D, ("io",)),
    "i2c": ("I2C1", "I2C1 or I2C2", ("i2c",)),
    "motor": ("MD", "MD", ("motor",)),
    "ble": ("ESP", "ESP (built in)", ("onboard",)),
}

# Parts whose signal is not on the jack's "sig" pin: {class name: pin role}. The light and flame
# modules put their on/off signal on RJ11 pin 4.
PART_PINS = {"Light": "sig2", "Flame": "sig2"}

JACK_NAMES = tuple(JACKS)


def jack(name):
    return JACKS.get(name)


def pin(name, role="sig"):
    return JACKS[name]["pins"][role]
