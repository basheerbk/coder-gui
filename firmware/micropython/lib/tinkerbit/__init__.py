# TinkerBit library: kit parts by jack name. GPIO numbers and jack rules live only in board.py.
import gc
import json
import os
import sys
import time

import machine
import micropython
from machine import Pin

from . import board

VERSION = "0.4.0"
API = 2

ANALOG_SAMPLES = 12
DHT_PERIOD_MS = 2000
MPU_RETRY_MS = 5000
# A missing RFID reader or heartbeat sensor is looked for again this often.
FIND_AGAIN_MS = 5000
ULTRA_TIMEOUT_US = 30000
BUTTON_SETTLE_MS = 10
RFID_SPI_HZ = 1000000


class TinkerBitError(Exception):
    pass


_parts = {}
_begun = False
_radio = False
_ble = False
_i2c = {}
_pwms = []
_said = {}


def _fail(msg):
    raise TinkerBitError(msg)


def _say_once(key, msg):
    if key not in _said:
        _said[key] = True
        print(msg)


def radio(on):
    """Tell the library WiFi/Cloud is on or off (tinkerbit.cloud calls this)."""
    global _radio
    _radio = bool(on)


def bluetooth(on):
    """Mark Bluetooth on or off. Cloud and Bluetooth never run together."""
    global _ble
    if on and _radio:
        _fail("Cloud and Bluetooth can't run together. Turn Cloud off first.")
    _ble = bool(on)


def _wifi_on():
    # Asking network.WLAN() would start the WiFi driver (RAM cost), and built-in modules
    # never appear in sys.modules, so only the Cloud flag is checked here. Programs that
    # start WiFi themselves get the same message from the OSError that ADC2 raises.
    return _radio


_RESET_NAMES = (
    ("PWRON_RESET", "power_on"),
    ("HARD_RESET", "hard"),
    ("WDT_RESET", "watchdog"),
    ("DEEPSLEEP_RESET", "deepsleep"),
    ("SOFT_RESET", "soft"),
)


def _reset_name():
    cause = machine.reset_cause()
    for const, name in _RESET_NAMES:
        if getattr(machine, const, None) == cause:
            return name
    return str(cause)


def info():
    try:
        st = os.statvfs("/")
        flash_free = st[0] * st[3]
    except Exception:
        flash_free = -1
    try:
        import tbsys  # only in TinkerBit firmware (Stage B)

        fw = "tinkerbit"
    except ImportError:
        fw = "stock"
    gc.collect()
    data = {
        "id": board.ID,
        "board": board.BOARD,
        "rev": board.REV,
        "mcu": board.MCU,
        "lib": VERSION,
        "api": API,
        "jacks": len(board.JACKS),
        "uid": "".join("%02x" % b for b in machine.unique_id()),
        "mpy": ".".join(str(n) for n in sys.implementation.version[:3]),
        "fw": fw,
        "flash_free": flash_free,
        "heap_free": gc.mem_free(),
        "reset": _reset_name(),
        "up_ms": time.ticks_ms(),
    }
    print("TB_INFO " + json.dumps(data))


def begin():
    """Put every output in a safe state. Safe to call more than once."""
    global _begun
    for names, level in ((board.SAFE_HIGH, 1), (board.SAFE_LOW, 0)):
        for name in names:
            for gpio in board.JACKS[name]["pins"].values():
                Pin(gpio, Pin.OUT, value=level)
    _begun = True


def stop_all():
    """Turn off motors, buzzer, LEDs and pumps, release the relays, stop PWM and the Cloud."""
    cloud = sys.modules.get("tinkerbit.cloud")
    if cloud and cloud._started:
        try:
            cloud.end()
        except Exception as e:
            print("stop_all:", e)
    for part in list(_parts.values()):
        try:
            part._stop()
        except Exception as e:
            print("stop_all:", e)
    while _pwms:
        try:
            _pwms.pop().deinit()
        except Exception:
            pass
    begin()


def _bus_of(jack):
    return board.JACKS[jack].get("bus", jack)


def _use(cls):
    """(default jack, where it goes in words, jack kinds that fit) on this board."""
    use = board.USES.get(cls.USE)
    if use is None:
        _fail("The {} does not work with the {} board.".format(cls.NAME, board.BOARD))
    return use


def _adc2_off(name, jack=None):
    """The message for a part on a jack that WiFi switches off ("adc2" in board.py)."""
    came = " from {}".format(jack) if jack else ""
    return "A ports are off while Cloud/WiFi is on. Move the {}{} to {}".format(name, came, board.USES["io"][0])


def _check(cls, jack, where, kinds):
    spec = board.jack(jack)
    if spec is None:
        _fail("There is no jack called {}. Jacks: {}".format(jack, ", ".join(board.JACK_NAMES)))
    kind = spec["kind"]
    if kind not in kinds:
        if kind == "ultra":
            _fail("{} is only for the distance sensor (HC-SR04). Plug the {} into {}.".format(jack, cls.NAME, where))
        _fail("The {} can't go on {}. Use {}.".format(cls.NAME, jack, where))
    if cls.USE == "analog" and not spec.get("analog"):
        _fail("The {} needs an A jack ({}).".format(cls.NAME, where))
    for other in spec.get("shares", ()):
        if other in _parts:
            _fail("{} and {} can't be used together (they share a wire). Unplug one.".format(jack, other))
    if spec.get("adc2") and _wifi_on():
        _fail(_adc2_off(cls.NAME) + ", or turn Cloud off.")
    if spec.get("boot"):
        _say_once(jack, "Note: {} is the BOOT pin. If the board will not start, unplug the {} from {}.".format(jack, cls.NAME, jack))


class _Part:
    USE = "io"  # the entry in board.USES
    NAME = "part"
    SHARED_BUS = False

    def __new__(cls, jack=None):
        default, where, kinds = _use(cls)
        jack = jack or default
        # Parts on an I2C bus are cached per bus and type (two jacks can be the same wires);
        # every other part owns its jack.
        key = (_bus_of(jack), cls.__name__) if cls.SHARED_BUS and jack in board.JACKS else jack
        part = _parts.get(key)
        if part is not None:
            if type(part) is cls:
                return part
            _fail("{} already has the {}. One part per jack: pick another jack.".format(jack, part.NAME))
        _check(cls, jack, where, kinds)
        if not _begun:
            begin()
        part = object.__new__(cls)
        part.jack = jack
        part._setup()
        _parts[key] = part
        return part

    def __init__(self, jack=None):
        pass

    def _gpio(self, role=None):
        return board.pin(self.jack, role or board.PART_PINS.get(type(self).__name__, "sig"))

    def _setup(self):
        pass

    def _stop(self):
        pass

    def __repr__(self):
        return "<{} on {}>".format(self.NAME, self.jack)


class _Output(_Part):
    OFF_AT_START = True

    def _setup(self):
        self._pin = Pin(self._gpio(), Pin.OUT, value=0)
        self._pwm = None

    def on(self):
        self._write(1)

    def off(self):
        self._write(0)

    def value(self):
        return self._pin.value()

    def _write(self, v):
        if self._pwm is not None:
            self._pwm.duty_u16(65535 if v else 0)
        else:
            self._pin.value(1 if v else 0)

    def _stop(self):
        if self._pwm is not None:
            try:
                self._pwm.deinit()
            except Exception:
                pass
            if self._pwm in _pwms:
                _pwms.remove(self._pwm)
            self._pwm = None
            self._pin = Pin(self._gpio(), Pin.OUT, value=0)
        self._pin.value(0)


class Led(_Output):
    NAME = "LED"
    USE = "led"

    def toggle(self):
        self._write(0 if self.value() else 1)

    def brightness(self, level):
        level = max(0, min(255, int(level)))
        if self._pwm is None:
            self._pwm = machine.PWM(self._pin, freq=1000, duty_u16=0)
            _pwms.append(self._pwm)
        self._pwm.duty_u16(level * 257)

    def blink(self, ms=500, times=1):
        for _ in range(int(times)):
            self.on()
            time.sleep_ms(int(ms))
            self.off()
            time.sleep_ms(int(ms))


BOOT_FILE = "/tb_boot.json"
_boot_off = None


def _remember_off_at_boot(jack):
    """Record a jack that must stay LOW from power-up (pump, lock, buzzer); boot.py reads
    the file. The first part of a run replaces the old list, so unplugged parts drop out.
    The file is only written when the list changes, to spare the flash."""
    global _boot_off
    try:
        with open(BOOT_FILE) as f:
            saved = json.load(f).get("off", [])
    except (OSError, ValueError):
        saved = []
    if _boot_off is None:
        _boot_off = []
    if jack not in _boot_off:
        _boot_off.append(jack)
    if sorted(saved) != sorted(_boot_off):
        try:
            with open(BOOT_FILE, "w") as f:
                json.dump({"off": sorted(_boot_off)}, f)
        except OSError as e:
            print("Could not save the boot settings:", e)


class _KeepOffOutput(_Output):
    """Outputs that must never run while the board starts (they draw power or move things)."""

    def _setup(self):
        _Output._setup(self)
        _remember_off_at_boot(self.jack)


class Buzzer(_KeepOffOutput):
    NAME = "buzzer"

    def beep(self, ms=200):
        self.on()
        time.sleep_ms(int(ms))
        self.off()

    def tone(self, freq=1000):
        """Play a note (for a passive buzzer) until no_tone() or stop."""
        freq = max(31, min(20000, int(freq)))
        if self._pwm is None:
            self._pwm = machine.PWM(self._pin, freq=freq, duty_u16=32768)
            _pwms.append(self._pwm)
        else:
            self._pwm.freq(freq)
            self._pwm.duty_u16(32768)

    def no_tone(self):
        self._stop()


class Relay(_Output):
    NAME = "relay"


class Pump(_KeepOffOutput):
    NAME = "water pump"


class Lock(_KeepOffOutput):
    """Solenoid door lock: open() for a few seconds at a time (it heats up)."""
    NAME = "door lock"

    def open(self):
        self.on()

    def close(self):
        self.off()


class Servo(_Part):
    NAME = "servo"
    FREQ = 50
    MIN_US = 500
    MAX_US = 2400

    def _setup(self):
        self._pwm = machine.PWM(Pin(self._gpio()), freq=self.FREQ, duty_ns=0)
        _pwms.append(self._pwm)
        self._angle = None
        self.angle(90)

    def angle(self, degrees=None):
        """Move to 0-180 degrees; with no argument, the last angle set."""
        if degrees is None:
            return self._angle
        degrees = max(0, min(180, int(degrees)))
        if self._pwm is None:
            self._setup()
        us = self.MIN_US + (self.MAX_US - self.MIN_US) * degrees // 180
        self._pwm.duty_ns(us * 1000)
        self._angle = degrees
        return degrees

    def _stop(self):
        # No pulses: the arm goes limp, as after a reset.
        if self._pwm is not None:
            try:
                self._pwm.deinit()
            except Exception:
                pass
            if self._pwm in _pwms:
                _pwms.remove(self._pwm)
            self._pwm = None


class Motors(_Part):
    """Motor driver on MD (L293D or DRV8833): motor A and motor B, speed 0-255 forward or backward."""
    NAME = "motor driver"
    USE = "motor"
    FREQ = 1000
    PINS = {"A": ("a1", "a2"), "B": ("b1", "b2")}

    def _setup(self):
        self._pwm = {}
        for role in ("a1", "a2", "b1", "b2"):
            pwm = machine.PWM(Pin(self._gpio(role)), freq=self.FREQ, duty_u16=0)
            self._pwm[role] = pwm
            _pwms.append(pwm)

    def speed(self, motor="A", speed=180, forward=True):
        if not self._pwm:
            self._setup()
        motor = "B" if str(motor).upper() == "B" else "A"
        duty = max(0, min(255, int(speed))) * 257
        fwd, back = self.PINS[motor]
        self._pwm[fwd].duty_u16(duty if forward else 0)
        self._pwm[back].duty_u16(0 if forward else duty)

    def stop(self):
        for pwm in self._pwm.values():
            pwm.duty_u16(0)

    def _stop(self):
        for pwm in self._pwm.values():
            try:
                pwm.deinit()
            except Exception:
                pass
            if pwm in _pwms:
                _pwms.remove(pwm)
        self._pwm = {}


class Relay4(_Part):
    """4-channel relay board on MD. Active-low: a channel is on while its pin is LOW."""
    NAME = "4-channel relay"
    USE = "relay4"
    ROLES = ("a1", "a2", "b1", "b2")

    def _setup(self):
        self._pins = [Pin(self._gpio(role), Pin.OUT, value=1) for role in self.ROLES]

    def channel(self, number, on=True):
        number = max(1, min(4, int(number)))
        self._pins[number - 1].value(0 if on else 1)

    def all(self, on=False):
        for p in self._pins:
            p.value(0 if on else 1)

    def _stop(self):
        self.all(False)


class Stepper(_Part):
    """4-wire stepper on ST, same step order as the Arduino Stepper library (200 steps a turn).
    ST has a strapping pin (see board.py): the coils are left off after every move."""
    NAME = "stepper motor"
    USE = "stepper"
    STEPS_PER_TURN = 200
    SEQUENCE = ((1, 0, 1, 0), (0, 1, 1, 0), (0, 1, 0, 1), (1, 0, 0, 1))

    def _setup(self):
        self._pins = [Pin(self._gpio(role), Pin.OUT, value=0) for role in ("in1", "in2", "in3", "in4")]
        self._phase = 0

    def move(self, steps=100, rpm=12):
        """Turn by steps (negative = backward) at rpm (1-60)."""
        steps = int(steps)
        rpm = max(1, min(60, int(rpm)))
        delay_us = 60 * 1000000 // (self.STEPS_PER_TURN * rpm)
        direction = 1 if steps >= 0 else -1
        try:
            for _ in range(abs(steps)):
                self._phase = (self._phase + direction) % 4
                for pin, level in zip(self._pins, self.SEQUENCE[self._phase]):
                    pin.value(level)
                time.sleep_us(delay_us)
        finally:
            self._stop()

    def _stop(self):
        for pin in self._pins:
            pin.value(0)


@micropython.viper
def _to_gnd(gpio: int, look: int, bit: int) -> int:
    # A wire that reads LOW: 1 when something connects it to GND, 0 when only the jack's 10k does.
    # It is set HIGH for about 0.2 us and let go. A loose wire stays HIGH for about 0.5 us, one on
    # GND falls at once. An interrupt can make it look too late, so one HIGH out of 4 tries counts.
    p = ptr32(gpio)
    q = ptr32(look)
    left = 4
    while left:
        p[2] = bit
        p[9] = bit
        a = q[0]
        a = q[0]
        p[10] = bit
        a = q[0]
        b = q[0]
        p[3] = bit
        if (a | b) & bit:
            return 0
        left -= 1
    return 1


class Button(_Part):
    """The board's BOOT button, or a button module on a D jack."""
    NAME = "button"
    USE = "button"

    def _setup(self):
        gpio = self._gpio()
        self._pin = Pin(gpio, Pin.IN, Pin.PULL_UP)
        # BOOT connects its pin to GND, also when it is held while the program starts.
        self._wire = None
        self._released = 1
        if board.JACKS[self.jack]["kind"] == "io":
            # A module may pull its wire up, pull it down or connect it to GND when pressed, so what
            # it does now is "released". The ESP32-S3's GPIO registers, for pins 0-31 and 32-48:
            high = gpio > 31
            self._wire = (0x60004000 + 12 * high, 0x6000403C + 4 * high, 1 << (gpio & 31))
            time.sleep_ms(BUTTON_SETTLE_MS)
            self._released = self._level()

    def _level(self):
        """1 HIGH, 0 LOW, -1 connected to GND."""
        level = self._pin.value()
        return -_to_gnd(*self._wire) if self._wire and not level else level

    def pressed(self):
        return self._level() != self._released


class _Detector(_Part):
    """On/off sensor with a digital output; ACTIVE_LOW parts pull it LOW when they detect."""
    ACTIVE_LOW = False

    def _setup(self):
        self._pin = Pin(self._gpio(), Pin.IN)

    def detected(self):
        return self._pin.value() == (0 if self.ACTIVE_LOW else 1)


class Obstacle(_Detector):
    NAME = "IR obstacle sensor"
    ACTIVE_LOW = True


class Pir(_Detector):
    """PIR motion sensor: it settles about a minute after power-up."""
    NAME = "PIR motion sensor"


class Reed(_Detector):
    NAME = "reed switch"
    ACTIVE_LOW = True


class Light(_Detector):
    """LDR module: detected() is True when it is dark (its screw sets how dark)."""
    NAME = "light sensor"


class Flame(_Detector):
    NAME = "flame sensor"
    ACTIVE_LOW = True


class Pot(_Part):
    NAME = "potentiometer"
    USE = "analog"

    def _setup(self):
        self._adc = machine.ADC(Pin(self._gpio()), atten=machine.ADC.ATTN_11DB)

    def raw(self):
        """One 0-4095 reading, averaged over ANALOG_SAMPLES."""
        adc2 = board.JACKS[self.jack].get("adc2")
        if adc2 and _wifi_on():
            _fail("A ports are off while Cloud/WiFi is on. Turn Cloud off to read the {}.".format(self.NAME))
        total = 0
        try:
            for _ in range(ANALOG_SAMPLES):
                total += self._adc.read_u16() >> 4
                time.sleep_us(100)
        except OSError:
            if not adc2:
                raise
            _fail("A ports are off while Cloud/WiFi is on. Turn Cloud off to read the {}.".format(self.NAME))
        return total // ANALOG_SAMPLES

    def read(self):
        return self.raw()


class Mic(Pot):
    NAME = "microphone"


class Gas(Pot):
    NAME = "MQ-2 gas sensor"


class Water(Pot):
    NAME = "water level sensor"


class Soil(Pot):
    NAME = "soil sensor"
    DRY = 3200
    WET = 1200

    def percent(self):
        """0 % dry to 100 % wet; -1 when the reading looks like a loose cable."""
        return self.percent_from(self.raw())

    def percent_from(self, raw):
        if raw < 50:
            return -1
        pct = (self.DRY - raw) * 100 // (self.DRY - self.WET)
        return max(0, min(100, pct))

    def read(self):
        return self.percent()


class Ultrasonic(_Part):
    NAME = "distance sensor"
    USE = "ultra"

    def _setup(self):
        self._trig = Pin(self._gpio("trig"), Pin.OUT, value=0)
        # Echo stays an input: driving it heats the module.
        self._echo = Pin(self._gpio("echo"), Pin.IN)

    def cm(self):
        """Distance in cm (2-400), or -1 when there is no valid echo."""
        self._trig.value(0)
        time.sleep_us(2)
        self._trig.value(1)
        time.sleep_us(10)
        self._trig.value(0)
        us = machine.time_pulse_us(self._echo, 1, ULTRA_TIMEOUT_US)
        if us <= 0:
            return -1
        cm = us // 58
        return cm if 2 <= cm <= 400 else -1

    def read(self):
        return self.cm()


def _time_to_look(part):
    """True when a missing part should be looked for now (at most every FIND_AGAIN_MS)."""
    now = time.ticks_ms()
    if part._looked_at is not None and time.ticks_diff(now, part._looked_at) < FIND_AGAIN_MS:
        return False
    part._looked_at = now
    return True


class Rfid(_Part):
    """RC522 card reader on 3D."""
    NAME = "RFID reader"
    USE = "spi"

    def _setup(self):
        self._ss = Pin(self._gpio("ss"), Pin.OUT, value=1)
        self._rst = Pin(self._gpio("rst"), Pin.OUT, value=1)
        self._dev = None
        self._looked_at = None

    def _reader(self):
        if self._dev is None and _time_to_look(self):
            from .rc522 import RC522

            spi = machine.SPI(2, baudrate=RFID_SPI_HZ, polarity=0, phase=0, sck=Pin(self._gpio("sck")),
                              mosi=Pin(self._gpio("mosi")), miso=Pin(self._gpio("miso")))
            dev = RC522(spi, self._ss, self._rst)
            if dev.begin():
                self._dev = dev
            else:
                _say_once("rfid", "RFID reader not found - check the 3D cable.")
        return self._dev

    def card(self):
        """The UID of a card just put on the reader, as hex ("04a3b2c1"), else "".
        A card left on the reader is read once."""
        dev = self._reader()
        if dev is None:
            return ""
        uid = dev.read_uid()
        if uid is None:
            if not dev.present():
                self._dev = None
                self._looked_at = time.ticks_ms()
            return ""
        return "".join("%02x" % b for b in uid)

    def read(self):
        return self.card()


class DHT11(_Part):
    NAME = "DHT11"
    USE = "dht"

    def _setup(self):
        import dht
        self._dev = dht.DHT11(Pin(self._gpio()))
        self._at = None
        self._t = -1
        self._h = -1

    def _measure(self):
        now = time.ticks_ms()
        if self._at is not None and time.ticks_diff(now, self._at) < DHT_PERIOD_MS:
            return
        self._at = now
        try:
            self._dev.measure()
            self._t = self._dev.temperature()
            self._h = self._dev.humidity()
        except OSError:
            self._t = -1
            self._h = -1
            _say_once("dht", "DHT11 not answering: plug it into {} and check the cable.".format(board.USES["dht"][0]))

    def temperature(self):
        self._measure()
        return self._t

    def humidity(self):
        self._measure()
        return self._h

    def read(self):
        return self.temperature()


def i2c(jack=None):
    """The I2C bus of a jack (the usual I2C jack when none is given), created once at 100 kHz.
    Jacks on the same wires share one bus."""
    jack = jack or board.USES["i2c"][0]
    bus = _bus_of(jack)
    if bus not in _i2c:
        spec = board.JACKS[jack]
        pins = spec["pins"]
        _i2c[bus] = machine.I2C(spec["port"], scl=Pin(pins["scl"]), sda=Pin(pins["sda"]), freq=board.I2C_FREQ)
    return _i2c[bus]


class _I2CPart(_Part):
    USE = "i2c"
    SHARED_BUS = True

    def _bus(self):
        return i2c(self.jack)


class Oled(_I2CPart):
    NAME = "OLED screen"
    ADDR = 0x3C

    def _setup(self):
        self._dev = None
        self._lines = [""] * 8

    def _screen(self):
        if self._dev is None:
            import ssd1306
            try:
                self._dev = ssd1306.SSD1306_I2C(128, 64, self._bus(), addr=self.ADDR)
            except OSError:
                _fail("OLED screen not found on {}: check the cable.".format(self.jack))
        return self._dev

    def text(self, message, line=0):
        line = max(0, min(7, int(line)))
        self._lines[line] = str(message)[:16]
        self._draw()

    def number(self, value, line=0):
        self.text(value, line)

    def show(self, message):
        """Clear the screen and write the message from the top, wrapping every 16 characters."""
        s = str(message)
        self._lines = [s[i * 16:(i + 1) * 16] for i in range(8)]
        self._draw()

    def clear(self):
        self._lines = [""] * 8
        self._draw()

    def _draw(self):
        dev = self._screen()
        dev.fill(0)
        for i, s in enumerate(self._lines):
            if s:
                dev.text(s, 0, i * 8)
        dev.show()


class Motion(_I2CPart):
    """MPU6050 with plain I2C reads (same math as Beginner Studio)."""
    NAME = "MPU6050"

    def _setup(self):
        self._addr = 0x68
        self._ready = False
        self._retry_at = None
        self._tilt = 0
        self._shake = -1

    def _write(self, reg, value):
        self._bus().writeto_mem(self._addr, reg, bytes([value]))

    def _begin(self):
        for addr in (0x68, 0x69):
            self._addr = addr
            try:
                # Wake up, +-2 g, +-250 deg/s, 44 Hz filter.
                self._write(0x6B, 0)
                self._write(0x1C, 0)
                self._write(0x1B, 0)
                self._write(0x1A, 3)
                time.sleep_ms(50)
                return True
            except OSError:
                pass
        self._addr = 0x68
        return False

    def _sample(self):
        if not self._ready:
            now = time.ticks_ms()
            if self._retry_at is not None and time.ticks_diff(now, self._retry_at) < MPU_RETRY_MS:
                return None
            self._retry_at = now
            self._ready = self._begin()
            if not self._ready:
                _say_once("mpu", "MPU6050 not found - check the I2C cable")
                return None
        try:
            raw = self._bus().readfrom_mem(self._addr, 0x3B, 14)
        except OSError:
            self._ready = False
            self._retry_at = time.ticks_ms()
            return None
        v = []
        for i in range(7):
            n = (raw[2 * i] << 8) | raw[2 * i + 1]
            v.append(n - 65536 if n & 0x8000 else n)
        return (v[0] / 16384, v[1] / 16384, v[2] / 16384, v[4] / 131, v[5] / 131, v[6] / 131)

    def update(self):
        import math
        sx = sy = sz = 0.0
        peak = 0.0
        n = 0
        for _ in range(10):
            s = self._sample()
            if s is not None:
                sx += s[0]
                sy += s[1]
                sz += s[2]
                g = math.sqrt(s[0] * s[0] + s[1] * s[1] + s[2] * s[2])
                spin = math.sqrt(s[3] * s[3] + s[4] * s[4] + s[5] * s[5])
                jolt = abs(g - 1.0) * 100 + spin / 5
                if jolt > peak:
                    peak = jolt
                n += 1
            elif not self._ready:
                break
            time.sleep_ms(5)
        if not n:
            self._tilt = 0
            self._shake = -1
            return
        self._tilt = int(round(math.atan2(sx, math.sqrt(sy * sy + sz * sz)) * 57.2958))
        self._shake = int(min(100.0, peak))

    def tilt(self):
        self.update()
        return self._tilt

    def shake(self):
        self.update()
        return self._shake

    def read(self):
        """(tilt, shake) from one measurement; shake is -1 when the sensor is not answering."""
        self.update()
        return self._tilt, self._shake


class Heartbeat(_I2CPart):
    """HW-605 (MAX30102) pulse sensor: put a fingertip on it and keep still."""
    NAME = "heartbeat sensor"
    # IR below this means no finger on the sensor (same rule as the Arduino code).
    NO_FINGER = 50000
    # SparkFun's getIR() waits this long for a new sample.
    WAIT_MS = 250

    def _setup(self):
        self._dev = None
        self._looked_at = None
        self._bpm = 0

    def _sensor(self):
        if self._dev is None and _time_to_look(self):
            from .max30102 import MAX30102, BeatDetector

            dev = MAX30102(self._bus())
            try:
                found = dev.begin()
            except OSError:
                found = False
            if found:
                self._dev = dev
                self._beats = BeatDetector()
                self._count = 0
                self._last_beat = None
            else:
                _say_once("pulse", "Heartbeat sensor (HW-605) not found - check the I2C cable and 3.3V.")
        return self._dev

    def bpm(self):
        """Beats per minute from the last two beats; 0 with no finger on the sensor, -1 while
        the sensor is not answering."""
        from .max30102 import SAMPLE_MS

        dev = self._sensor()
        if dev is None:
            return -1
        try:
            samples, lost = dev.read_ir()
            end = time.ticks_add(time.ticks_ms(), self.WAIT_MS)
            while not samples and time.ticks_diff(end, time.ticks_ms()) > 0:
                time.sleep_ms(SAMPLE_MS)
                samples, lost = dev.read_ir()
        except OSError:
            self._dev = None
            self._looked_at = time.ticks_ms()
            return -1
        # Beats are timed by sample number (one every SAMPLE_MS), so a slow loop does not skew them.
        self._count += lost
        for ir in samples:
            self._count += 1
            if self._beats.check(ir):
                if self._last_beat is not None:
                    self._bpm = 60000 // ((self._count - self._last_beat) * SAMPLE_MS)
                self._last_beat = self._count
        if samples and samples[-1] < self.NO_FINGER:
            self._bpm = 0
        return self._bpm

    def read(self):
        return self.bpm()


class HC05(_Part):
    """HC-05 on the UART jack. It shares UART0 with USB serial and the REPL, so a program
    that uses it runs from Upload only and Stop needs a hard reset."""
    NAME = "HC-05"
    USE = "uart"
    BAUD = 9600

    def _setup(self):
        import micropython
        import select
        # Bytes from the phone must reach the program, not stop it.
        micropython.kbd_intr(-1)
        # Only the baud rate changes: the REPL keeps the UART and its receive buffer,
        # so reads go through sys.stdin.
        machine.UART(board.JACKS[self.jack]["uart"], baudrate=self.BAUD)
        self._poll = select.poll()
        self._poll.register(sys.stdin, select.POLLIN)
        self._buf = ""

    def send(self, text):
        sys.stdout.write(str(text) + "\n")

    def read_line(self):
        """The next full line from the phone, or None when nothing complete arrived yet."""
        while self._poll.poll(0):
            ch = sys.stdin.read(1)
            if not ch:
                break
            if ch == "\n":
                line, self._buf = self._buf.strip("\r"), ""
                return line
            self._buf += ch
        return None


class Ble(_Part):
    """Bluetooth LE built into the board, with the service phone apps used with the Arduino
    code. Cloud and Bluetooth never run together."""
    NAME = "Bluetooth"
    USE = "ble"

    def _setup(self):
        self._dev = None
        self._peripheral()

    def _peripheral(self):
        if self._dev is None:
            bluetooth(True)
            from .ble import Peripheral

            self._dev = Peripheral()
        return self._dev

    def advertise(self, name="TinkerBit"):
        """Show up on phones as name (up to 29 bytes)."""
        self._peripheral().advertise(name)

    def send(self, text):
        """Send text to a connected phone (the first 20 bytes)."""
        return self._peripheral().send(text)

    def connected(self):
        return self._dev is not None and self._dev.connected()

    def _stop(self):
        if self._dev is not None:
            self._dev.close()
            self._dev = None
        bluetooth(False)
