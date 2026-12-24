"""The TinkerBit ESP32-S3: its jack map must be complete and possible on the chip, then the board
on the simulator."""
import json
import os
import re
import shutil
import threading

import board_sim
import mocks
import pytest

from conftest import BENCH_MAP, BOARD_MAP, BOARD_PY, boot_files, library_files, read

S3 = BOARD_MAP
# Pins that decide how the chip starts, and the pins of its USB socket.
STRAPS = {0, 3, 45, 46}
USB = {19, 20}
MAPS = pytest.mark.parametrize("m", [BOARD_MAP, BENCH_MAP], ids=["board", "bench"])


def run(h, code):
    out, err = h.exec_raw(code)
    assert err == "", err
    return out.strip()


def run_err(h, code):
    out, err = h.exec_raw(code)
    assert err, "expected an error, got output %r" % out
    return err.strip().splitlines()[-1]


@pytest.fixture
def s3(make_board):
    """ESP32-S3 with TinkerBit firmware (library and jack map frozen in), in the raw REPL."""
    b, h = make_board(firmware="stage_b")
    h.read_until(">>> ")
    h.enter_raw()
    h.install_files({"/boot.py": read("boot.py")})
    return b, h


# ---------------- the jack map, and the made-up one the tests use ----------------
def test_both_maps_define_the_same_names():
    names = [{n for n in vars(m) if not n.startswith("_")} for m in (BOARD_MAP, BENCH_MAP)]
    assert names[0] == names[1]


@MAPS
def test_uses_point_at_jacks_that_fit(m):
    for use, (default, where, kinds) in m.USES.items():
        assert m.JACKS[default]["kind"] in kinds, use
        assert where, use
        assert {j["kind"] for j in m.JACKS.values()} >= set(kinds), use
        if use == "ultra":
            assert all({"trig", "echo"} <= set(j["pins"]) for j in m.JACKS.values() if j["kind"] in kinds)
    assert m.JACKS[m.USES["analog"][0]].get("analog")


@MAPS
def test_pins_exist_and_are_marked_right(m):
    for name, spec in m.JACKS.items():
        pins = set(spec["pins"].values())
        assert pins <= mocks.VALID_PINS, name
        if spec.get("analog"):
            sig = spec["pins"]["sig"]
            assert sig in mocks.ADC1_PINS | mocks.ADC2_PINS, name
            assert bool(spec.get("adc2")) == (sig in mocks.ADC2_PINS), name
        if spec["kind"] == "io":
            assert bool(spec.get("strap")) == bool(pins & STRAPS), name


def test_s3_wires_belong_to_one_jack_and_never_to_usb_or_startup():
    seen = {}
    for name, spec in S3.JACKS.items():
        for gpio in set(spec["pins"].values()):
            assert gpio not in seen, "%s and %s share GPIO %d" % (name, seen.get(gpio), gpio)
            seen[gpio] = name
    assert not USB & set(seen)
    assert {seen[g] for g in STRAPS if g in seen} == {"BTN"}


# ---------------- the S3 board ----------------
def test_s3_info(s3):
    b, h = s3
    line = run(h, "import tinkerbit\ntinkerbit.info()")
    data = json.loads(line[len("TB_INFO "):])
    assert data["id"] == "tinkerbit-s3" and data["board"] == "TinkerBit ESP32-S3"
    assert data["mcu"].startswith("ESP32-S3") and data["fw"] == "tinkerbit"
    assert data["jacks"] == len(S3.JACKS)


def test_s3_library_copied_as_files_works_too(make_board):
    b, h = make_board()
    h.read_until(">>> ")
    h.enter_raw()
    h.install_files(library_files())
    assert run(h, "import tinkerbit\nprint(tinkerbit.board.ID)") == "tinkerbit-s3"
    h.soft_reset_run_main()
    assert "TB_INFO " in h.read_until(">>> ").decode()
    assert (S3.pin("USR"), 1) in b.pin_log and b.pins[S3.pin("USR")]["value"] == 0


def test_s3_motor_pins_rest_low_from_boot(s3):
    b, h = s3
    h.soft_reset_run_main()
    h.read_until(">>> ")
    motor = list(S3.JACKS["MD"]["pins"].values())
    assert [b.pins[g] for g in motor] == [{"mode": "out", "pull": None, "value": 0}] * 4
    h.enter_raw()
    run(h, "import tinkerbit\ntinkerbit.begin()")
    assert [b.pins[g]["value"] for g in motor] == [0] * 4


def test_s3_motor_a_and_b_follow_the_interleaved_wires(s3):
    b, h = s3
    run(h, "import tinkerbit\nm = tinkerbit.Motors()\nm.speed('A', 255)")
    assert {g: p._duty for g, p in b.pwm.items()} == {10: 65535, 12: 0, 11: 0, 13: 0}
    run(h, "m.speed('A', 0)\nm.speed('B', 255, forward=False)")
    assert {g: p._duty for g, p in b.pwm.items()} == {10: 0, 12: 0, 11: 0, 13: 65535}


def test_s3_lights(s3):
    b, h = s3
    run(h, "import tinkerbit\ntinkerbit.Led().on()\ntinkerbit.Led('NET').on()\ntinkerbit.Led('D1').on()")
    assert [b.pins[g]["value"] for g in (47, 48, 17)] == [1, 1, 1]
    assert "A1" in run_err(h, "tinkerbit.Led('A1')")


def check_buttons(b, h):
    # BOOT connects its pin to GND, also when it is held while the program starts.
    b.inputs[0] = 0
    assert run(h, "import tinkerbit\nk = tinkerbit.Button()\nprint(k, k.pressed())") == "<button on BTN> True"
    b.inputs[0] = 1
    assert run(h, "print(k.pressed())") == "False"
    # A module may pull its wire up or down when pressed.
    for jack, released in (("D1", 0), ("D2", 1)):
        pin = S3.pin(jack)
        b.inputs[pin] = released
        assert run(h, "m = tinkerbit.Button('%s')\nprint(m.pressed())" % jack) == "False"
        for level in (1 - released, released):
            b.inputs[pin] = level
            b.driven.clear()
            assert run(h, "print(m.pressed())") == str(level != released)
            # Only a wire that reads LOW is set HIGH for a moment.
            assert set(b.driven) == (set() if level else {pin})
    assert "can't go on A1. Use BTN (the BOOT button on the board), D1, D2 or D3" in run_err(h, "tinkerbit.Button('A1')")


def check_button_to_gnd(b, h, jacks):
    # The kit's button only connects its wire to GND. The wire reads LOW either way: D1-D3 have 10k to GND.
    for jack in jacks:
        pin = S3.pin(jack)
        see = "print(g._pin.value(), g.pressed())"
        assert run(h, "import tinkerbit\ng = tinkerbit.Button('%s')\n%s" % (jack, see)) == "0 False"
        for down in (True, False, True, False):
            (b.grounded.add if down else b.grounded.discard)(pin)
            assert run(h, see) == "0 %s" % down
        assert b.driven[pin]["on"] is False and b.driven[pin]["high"] is False


def test_s3_button_is_boot_or_a_module_on_a_d_jack(s3):
    check_buttons(*s3)


def test_s3_button_that_only_connects_to_gnd(s3):
    b, h = s3
    check_button_to_gnd(b, h, ("D1", "D2", "D3"))
    b.driven.clear()
    b.grounded.add(0)
    assert run(h, "print(tinkerbit.Button().pressed())") == "True"
    assert not b.driven, "BOOT has no resistor in its way: never drive it"


def test_boot_py_lets_the_first_s3_firmware_use_a_button_module(make_board, tmp_path, monkeypatch):
    # Library 0.3.0 is frozen into that firmware. Its button was only BOOT.
    older = tmp_path / "lib"
    shutil.copytree(board_sim.LIB_DIR, str(older))
    only_boot = '"button": ("BTN", "BTN (the BOOT button on the board)", ("button",)),'
    board_py, n = re.subn(r'"button": \(.*\),', only_boot, read(BOARD_PY))
    init, k = re.subn(r'(class Button\(_Part\):).*?(?=\n\n\nclass )',
                      '\\1\n    NAME = "button"\n    USE = "button"\n\n    def _setup(self):\n'
                      '        self._pin = Pin(self._gpio(), Pin.IN, Pin.PULL_UP)\n\n    def pressed(self):\n'
                      '        return self._pin.value() == 0', read("lib/tinkerbit/__init__.py"), flags=re.S)
    assert (n, k) == (1, 1)
    (older / "tinkerbit" / "board.py").write_text(board_py, encoding="utf-8")
    (older / "tinkerbit" / "__init__.py").write_text(init, encoding="utf-8")
    monkeypatch.setattr(board_sim, "LIB_DIR", str(older))
    b, h = make_board(firmware="stage_b")
    h.read_until(">>> ")
    h.enter_raw()
    assert "can't go on D1" in run_err(h, "import tinkerbit\ntinkerbit.Button('D1')")
    h.install_files(boot_files())
    h.exit_raw()
    h.soft_reset_run_main()
    assert "TB_BOOT" not in h.read_until(">>> ").decode()
    h.enter_raw()
    check_buttons(b, h)
    check_button_to_gnd(b, h, ("D3",))
    check_taps(b, h, "D3")


def check_taps(b, h, jack):
    """tbbutton.py keeps a press that starts and ends while the program waits."""
    pin = S3.pin(jack) if jack != "BTN" else 0

    def wait(ms, presses=()):
        """The program waits, the button goes down and up at those times; then what pressed() says twice."""
        timers = [threading.Timer(at / 1000, act, (pin,)) for down, up in presses
                  for at, act in ((down, b.grounded.add), (up, b.grounded.discard))]
        h.write("import time\ntime.sleep_ms(%d)\nprint(k.pressed(), k.pressed())\n\x04" % ms)
        [t.start() for t in timers]
        out = h.read_until("\x04>").decode()
        [t.join() for t in timers]
        return out[out.index("OK") + 2:].split("\x04")[0].strip()

    assert run(h, "import tinkerbit\nk = tinkerbit.Button('%s')\nprint(k.pressed())" % jack) == "False"
    assert wait(300) == "False False"
    assert wait(500, [(100, 230)]) == "True False", "a tap is told once"
    assert wait(300) == "False False", "and never again"
    assert wait(700, [(80, 200), (330, 450)]) == "True False", "two taps in one wait are one press"
    # Held down: true at every look. The rest of a press the program already knows is not a new one.
    b.grounded.add(pin)
    assert wait(200) == "True True"
    assert wait(400, [(0, 150)]) == "False False"


def test_quick_taps_are_kept(make_board):
    b, h = make_board(firmware="stage_b")
    h.read_until(">>> ")
    h.enter_raw()
    h.install_files({"/lib/tbbutton.py": read("tbbutton.py")})
    assert run(h, "import tbbutton") == ""
    assert not b.timers, "no timer without a button"
    for jack in ("D1", "BTN"):
        check_taps(b, h, jack)


def test_one_odd_look_is_not_a_tap(make_board):
    b, h = make_board(firmware="stage_b")
    h.read_until(">>> ")
    h.enter_raw()
    h.install_files({"/lib/tbbutton.py": read("tbbutton.py")})
    # The timer's looks, one by one: only two in a row that say "down" are a press.
    see = """
import tbbutton, tinkerbit
k = tinkerbit.Button("D1")
looks = []
tbbutton._down = lambda b: looks.pop(0)
def told(*seen):
    looks.extend(seen)
    [tbbutton._watch(None) for _ in range(len(seen))]
    looks.append(False)
    return k.pressed()
print(told(True, False, False), told(False, True, False, True, False), told(False, True, True, False))
"""
    no_timer = "import machine\nclass NoTimer:\n    PERIODIC = 1\n    def __init__(self, *a, **k):\n        pass\nmachine.Timer = NoTimer"
    assert run(h, no_timer) == ""
    assert run(h, see) == "False False True"


def test_s3_analog_keeps_working_with_wifi_on(s3):
    b, h = s3
    b.analog[1], b.analog[2] = 1000, 2200
    out = run(h, "import tinkerbit, network\ntinkerbit.radio(True)\nnetwork.WLAN(network.STA_IF).active(True)\n"
                 "print(tinkerbit.Gas().read(), tinkerbit.Soil('A2').percent())")
    assert out.split() == ["1000", "50"]
    assert "Use A1 or A2" in run_err(h, "tinkerbit.Pot('D2')")


def test_s3_cloud_starts_with_a_sensor_on_a1(s3):
    b, h = s3
    out = run(h, "import tinkerbit\nfrom tinkerbit import cloud\ng = tinkerbit.Gas()\n"
                 "cloud.begin('test-ssid', 'not-a-real-password', 'test.mosquitto.org', 'proto-001', 'not-a-real-token')\n"
                 "print('reading', g.read())")
    assert "reading 2048" in out


def test_s3_distance_sensor_on_any_d_jack(s3):
    b, h = s3
    assert run(h, "import tinkerbit\nprint(tinkerbit.Ultrasonic().cm(), tinkerbit.Ultrasonic('D3').cm())") == "20 20"
    assert [b.pins[g]["mode"] for g in (17, 18, 39, 40)] == ["out", "in", "out", "in"]


def test_s3_light_and_flame_use_the_second_wire(s3):
    b, h = s3
    b.inputs.update({17: 0, 18: 1, 14: 1, 21: 0, 39: 1, 40: 0})
    out = run(h, "import tinkerbit\nprint(tinkerbit.Light('D1').detected(), tinkerbit.Flame('D2').detected(), "
                 "tinkerbit.Pir('D3').detected())")
    assert out == "True True True"


def test_s3_two_separate_i2c_buses(s3):
    b, h = s3
    screen, motion = b.i2c_devices[0x3C], b.i2c_devices[0x68]
    b.i2c_bus_devices = {0: {0x3C: screen}, 1: {0x68: motion}}
    motion.accel = (16384, 0, 0)
    assert run(h, "import tinkerbit\no = tinkerbit.Oled()\no.text('Hi')\nm = tinkerbit.Motion('I2C2')\nprint(m.read())") == "(90, 0)"
    assert b.i2c_pins == {0: (8, 9), 1: (41, 42)} and b.i2c_freq == S3.I2C_FREQ
    assert run(h, "print(tinkerbit.Oled('I2C2') is o)") == "False"
    assert "OLED screen not found on I2C2" in run_err(h, "tinkerbit.Oled('I2C2').text('x')")


def test_s3_dht_goes_on_a_d_jack(s3):
    b, h = s3
    assert run(h, "import tinkerbit\nprint(tinkerbit.DHT11().temperature())") == "24"
    b.dht_default = None
    assert "plug it into D1" in run(h, "print(tinkerbit.DHT11('D2').temperature())")


@pytest.mark.parametrize("part", ["Stepper", "Rfid", "HC05", "Relay4"])
def test_s3_parts_it_has_no_jack_for_say_so(s3, part):
    b, h = s3
    assert "does not work with the TinkerBit ESP32-S3 board" in run_err(h, "import tinkerbit\ntinkerbit.%s()" % part)


def test_s3_motors_servos_and_a_dimmed_light_fit_together(s3):
    b, h = s3
    run(h, "import tinkerbit\ntinkerbit.Motors()\nfor j in ('D1', 'D2', 'D3'):\n tinkerbit.Servo(j)\ntinkerbit.Led().brightness(80)")
    assert len(b.pwm) == 8
    run(h, "tinkerbit.stop_all()")
    assert not b.pwm and all(b.pins[g]["value"] == 0 for g in S3.JACKS["MD"]["pins"].values())


def test_s3_buzzer_stays_off_from_boot(s3):
    b, h = s3
    run(h, "import tinkerbit\ntinkerbit.Buzzer('D2')")
    b.pins.clear()
    h.soft_reset_run_main()
    h.read_until(">>> ")
    assert b.pins[14] == {"mode": "out", "pull": None, "value": 0}


def test_s3_safe_mode_recovers_a_stuck_program(s3):
    b, h = s3
    h.install_files({"/main.py": "import micropython\nmicropython.kbd_intr(-1)\nwhile True:\n    pass\n"})
    for _ in range(3):
        assert h.recover()
        # Safe mode lands in the raw REPL by itself.
        h.read_until("raw REPL; CTRL-B to exit\r\n>")
        assert run(h, "print('back')") == "back"
