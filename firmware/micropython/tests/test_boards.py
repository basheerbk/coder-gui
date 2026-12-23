"""Every board: its jack map must be complete and possible on its chip. Then the TinkerBit
ESP32-S3 on the simulator; the other test files run the Maker ESP32."""
import json

import mocks
import pytest

from conftest import JACK_MAPS, library_files, load_board_map, read

S3 = load_board_map("esp32s3")
# Pins that decide how the chip starts, and the pins of its USB socket.
STRAPS = {"esp32": {0, 2, 5, 12, 15}, "esp32s3": {0, 3, 45, 46}}
S3_USB = {19, 20}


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
    b, h = make_board(firmware="stage_b", chip="esp32s3")
    h.read_until(">>> ")
    h.enter_raw()
    h.install_files({"/boot.py": read("boot.py")})
    return b, h


# ---------------- jack maps ----------------
def test_both_maps_define_the_same_names():
    names = [{n for n in vars(load_board_map(c)) if not n.startswith("_")} for c in JACK_MAPS]
    assert names[0] == names[1]


@pytest.mark.parametrize("chip", JACK_MAPS)
def test_uses_point_at_jacks_that_fit(chip):
    m = load_board_map(chip)
    for use, (default, where, kinds) in m.USES.items():
        assert m.JACKS[default]["kind"] in kinds, use
        assert where, use
        assert {j["kind"] for j in m.JACKS.values()} >= set(kinds), use
    assert m.JACKS[m.USES["analog"][0]].get("analog")
    for j in m.JACKS.values():
        if j["kind"] == "ultra" or (chip == "esp32s3" and j["kind"] == "io"):
            assert {"trig", "echo"} <= set(j["pins"])


@pytest.mark.parametrize("chip", JACK_MAPS)
def test_pins_exist_and_are_marked_right(chip):
    m, facts = load_board_map(chip), mocks.CHIPS[chip]
    for name, spec in m.JACKS.items():
        pins = set(spec["pins"].values())
        assert pins <= facts.valid, name
        if spec.get("analog"):
            sig = spec["pins"]["sig"]
            assert sig in facts.adc1 | facts.adc2, name
            assert bool(spec.get("adc2")) == (sig in facts.adc2), name
        if spec["kind"] == "io":
            assert bool(spec.get("strap")) == bool(pins & STRAPS[chip]), name


def test_s3_wires_belong_to_one_jack_and_never_to_usb_or_startup():
    seen = {}
    for name, spec in S3.JACKS.items():
        for gpio in set(spec["pins"].values()):
            assert gpio not in seen, "%s and %s share GPIO %d" % (name, seen.get(gpio), gpio)
            seen[gpio] = name
    assert not S3_USB & set(seen)
    assert {seen[g] for g in STRAPS["esp32s3"] if g in seen} == {"BTN"}


# ---------------- the S3 board ----------------
def test_s3_info(s3):
    b, h = s3
    line = run(h, "import tinkerbit\ntinkerbit.info()")
    data = json.loads(line[len("TB_INFO "):])
    assert data["id"] == "tinkerbit-s3" and data["board"] == "TinkerBit ESP32-S3"
    assert data["mcu"].startswith("ESP32-S3") and data["fw"] == "tinkerbit"
    assert data["jacks"] == len(S3.JACKS)


def test_s3_library_copied_as_files_works_too(make_board):
    b, h = make_board(chip="esp32s3")
    h.read_until(">>> ")
    h.enter_raw()
    h.install_files(library_files(chip="esp32s3"))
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


def test_s3_button_is_the_boot_button_only(s3):
    b, h = s3
    b.inputs[0] = 0
    assert run(h, "import tinkerbit\nk = tinkerbit.Button()\nprint(k.pressed())") == "True"
    b.inputs[0] = 1
    assert run(h, "print(k.pressed())") == "False"
    assert "can't go on D1. Use BTN" in run_err(h, "tinkerbit.Button('D1')")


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


def test_s3_usb_has_no_baud_rate(s3):
    b, h = s3
    b.set_host_baud(9600)
    assert run(h, "print('clear')") == "clear"
