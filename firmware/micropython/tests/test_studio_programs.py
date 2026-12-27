"""The MicroPython Beginner Studio writes (src/beginner-studio/domain/pycodegen.js), run on the
simulated board with TinkerBit firmware and the files Studio puts there: every built-in template, and
projects with every part on every jack Studio lets it go into, must start, loop with the sensors
both idle and triggered, and stop on Ctrl-C without any error."""
import base64
import json
import os
import re
import shutil
import subprocess
import time

import pytest

from conftest import BOARD_MAP, PROTO, always_model, boot_files, read

# Test values only, like test_cloud.py: never a real network or device key.
CLOUD_CONFIG = {
    "wifi_ssid": "test-ssid",
    "wifi_password": "not-a-real-password",
    "host": "test.mosquitto.org",
    "port": 8886,
    "ws_port": 8081,
    "device_id": "proto-001",
    "token": "not-a-real-token",
    "utc": [2026, 12, 24, 15, 31, 0],
}

REPO = os.path.dirname(os.path.dirname(PROTO))
NODE = shutil.which("node")


def _programs():
    if not NODE:
        return {}
    out = subprocess.run([NODE, os.path.join(PROTO, "tools", "studio_python.js")],
                         cwd=REPO, capture_output=True, timeout=120)
    if out.returncode:
        raise RuntimeError(out.stderr.decode("utf-8", "replace"))
    return json.loads(out.stdout.decode("utf-8"))


PROGRAMS = _programs()
RUNNABLE = sorted(k for k in PROGRAMS if not k.startswith("extra-recorder-"))
needs_node = pytest.mark.skipif(not NODE, reason="node is not installed")

ERROR_LINE = re.compile(r"\b\w+(Error|Exception)\b")
SENSORS_AI = re.compile(r"tbai\.Sensors\(_ai_read, (\d+)\)")
STILL = (0, 0, 16384)
# 1 g on X and Z: hard enough to start a move.
MOVING = (16384, 0, 16384)


def ai_files(code):
    """Edge AI programs need tbai.py and examples: a model that always answers thing 1."""
    if "import tbai" not in code:
        return {}
    sensors = SENSORS_AI.search(code)
    return {"/lib/tbai.py": read("tbai.py"), "/ai_model.bin": always_model(int(sensors.group(1)) if sensors else 24)}


def start_board(make_board):
    """A board waiting for files, and the one Studio puts on it before any program."""
    b, h = make_board(firmware="stage_b")
    h.read_until(">>> ")
    h.enter_raw()
    return b, h, boot_files()


def run_program(make_board, code):
    """Upload a program, run its loop with the sensors triggered and idle, stop it."""
    cloud = "from tinkerbit import cloud" in code
    b, h, files = start_board(make_board)
    if cloud:
        files["/config.json"] = json.dumps(CLOUD_CONFIG)
    files.update(ai_files(code))
    files["/main.py"] = code
    h.install_files(files)
    mpu = b.i2c_devices.get(0x68)
    if mpu:
        mpu.accel = STILL
    b.time_scale = 0.02
    h.soft_reset_run_main()
    time.sleep(0.5)
    # Triggered: buttons pressed, active-high sensors on, analog sensors high, the board moving.
    wires = [g for j in BOARD_MAP.JACKS.values() if j["kind"] in ("io", "analog", "button")
             for role, g in j["pins"].items() if role in ("sig", "sig2")]
    for wire in wires:
        b.inputs[wire] = 0 if "btn" in code else 1
        b.analog[wire] = 3500
    if mpu:
        mpu.accel = MOVING
    early = ""
    if "import tbai" in code:
        # A move takes a few real seconds in the simulator: wait for the AI's first answer.
        early = h.read_until("Edge AI: ", timeout=30).decode("utf-8", "replace")
    time.sleep(0.5)
    for wire in wires:
        b.inputs[wire] = 1 - b.inputs[wire]
        b.analog[wire] = 300
    if mpu:
        mpu.accel = STILL
    time.sleep(0.5)
    h.write(b"\x03")
    out = early + h.read_until(">>> ", timeout=5).decode("utf-8", "replace")
    assert "TinkerBit Beginner ready" in out
    errors = [l for l in out.splitlines() if ERROR_LINE.search(l)]
    assert not errors, out[-1500:]
    assert "KeyboardInterrupt" in out
    if cloud:
        assert 'Cloud: joining WiFi "test-ssid"' in out
        assert "Cloud: connected (port 8886)" in out
        assert "not-a-real-password" not in out and "not-a-real-token" not in out
    # The loop ran: something printed after the program's own setup lines.
    loop_lines = [l for l in out.splitlines() if l and "ready" not in l and "Traceback" not in l]
    assert len(loop_lines) > 3, out[-800:]
    return out


@needs_node
def test_every_program_is_valid_python():
    assert len(RUNNABLE) > 50
    for tid, p in PROGRAMS.items():
        compile(p["code"], tid, "exec")


@needs_node
def test_programs_use_every_jack_a_part_can_go_into():
    used = set(re.findall(r'tinkerbit\.(\w+)\("(\w+)"\)', "\n".join(p["code"] for p in PROGRAMS.values())))
    on_d = ("Led", "Button", "Relay", "Buzzer", "Servo", "DHT11", "Ultrasonic", "Obstacle", "Light", "Flame")
    assert {(part, jack) for part in on_d for jack in ("D1", "D2", "D3")} <= used
    assert {(part, jack) for part in ("Soil", "Gas") for jack in ("A1", "A2")} <= used
    assert {(part, jack) for part in ("Oled", "Motion") for jack in ("I2C1", "I2C2")} <= used
    assert {("Motors", "MD"), ("Ble", "ESP"), ("Led", "USR"), ("Button", "BTN")} <= used


@needs_node
@pytest.mark.parametrize("tid", RUNNABLE)
def test_program_runs_on_the_board(make_board, tid):
    run_program(make_board, PROGRAMS[tid]["code"])


@needs_node
def test_button_lamp_with_the_kits_button(make_board):
    """The kit's button connects its wire to GND."""
    b, h, files = start_board(make_board)
    files["/main.py"] = PROGRAMS["button-lamp"]["code"]
    h.install_files(files)
    b.time_scale = 0.02
    h.soft_reset_run_main()
    assert "PRESSED" not in h.read_until("Button: open").decode()
    for _ in range(2):
        b.grounded.add(BOARD_MAP.pin("D1"))
        h.read_until("Button: PRESSED")
        h.read_until("LED: ON")
        b.grounded.clear()
        h.read_until("Button: open")
    h.write(b"\x03")


def test_reads_two_distance_sensors(make_board):
    out = run_program(make_board, PROGRAMS["extra-two-distance"]["code"])
    assert "HC-SR04 1 cm=" in out and "HC-SR04 2 cm=" in out


@needs_node
@pytest.mark.parametrize("kind,sig,n", [
    ("motion", "motion:mpu6050+py", 24),
    ("sensors", "sensors:distance+gasLevel+motionSeen+py", 3),
])
def test_studio_edge_ai_recorder_streams_examples(make_board, kind, sig, n):
    """The recorder Studio puts on the board while a student teaches the AI: it says hello with the
    signature the Edge AI page expects, then examples."""
    code = PROGRAMS["extra-recorder-%s" % kind]["code"]
    assert "while True" not in code and "cloud" not in code
    b, h, files = start_board(make_board)
    files["/lib/tbai.py"] = read("tbai.py")
    files["/main.py"] = code
    h.install_files(files)
    b.time_scale = 0.02
    mpu = b.i2c_devices[0x68]
    mpu.accel = MOVING
    h.soft_reset_run_main()
    out = h.read_until("TBAI1,F,", timeout=30).decode("utf-8", "replace")
    out += h.read_until("\r\n", timeout=5).decode("utf-8", "replace")
    h.write(b"\x03")
    out += h.read_until(">>> ", timeout=5).decode("utf-8", "replace")
    assert "TBAI1,H,%s,%s,%d" % (kind, sig, n) in out
    example = [l for l in out.splitlines() if l.startswith("TBAI1,F,")][0]
    assert len(example.split(",")) == 2 + n
    errors = [l for l in out.splitlines() if ERROR_LINE.search(l) and "KeyboardInterrupt" not in l]
    assert not errors, out[-1500:]


@needs_node
def test_edge_ai_from_the_first_example_to_the_light(make_board):
    """The whole Edge AI path with one analog sensor: the recorder sends examples of low and high readings,
    Studio learns them, and the program turns the light on for "high" only."""
    part = os.environ.get("TB_TEACH_PART", "mq2")
    wire = BOARD_MAP.JACKS["A1"]["pins"]["sig"]

    def studio(*args):
        out = subprocess.run([NODE, os.path.join(PROTO, "tools", "studio_teach.js"), part, "A1"] + list(args),
                             cwd=REPO, capture_output=True, timeout=60)
        assert out.returncode == 0, out.stderr.decode("utf-8", "replace")[-1500:]
        return json.loads(out.stdout.decode("utf-8"))

    b, h, files = start_board(make_board)
    files["/lib/tbai.py"] = read("tbai.py")
    files["/main.py"] = studio()["code"]
    h.install_files(files)
    b.time_scale = 0.02

    def examples(level, n=2):
        b.analog[wire] = level
        h.read_until("TBAI1,F,", timeout=30)
        h.read_until("TBAI1,F,", timeout=30)  # the first one can still hold the reading from before
        rows = []
        while len(rows) < n:
            line = h.read_until("\r\n", timeout=30).decode("utf-8", "replace").strip()
            if "TBAI1" not in line:
                rows.append([float(x) for x in line.split(",")])
            elif line.startswith("TBAI1,F,"):
                rows.append([float(x) for x in line.split(",")[2:]])
        return rows * 5  # one a second is slow in here, and ten are needed

    b.analog[wire] = 300
    h.soft_reset_run_main()
    taught = [examples(300), examples(3500)]
    h.write(b"\x03")
    h.read_until(">>> ", timeout=5)
    assert max(max(r) for r in taught[0]) < min(min(r) for r in taught[1])

    made = studio(json.dumps(taught))
    assert made["problem"] is None
    h.enter_raw()
    h.install_files({"/main.py": made["code"], "/ai_model.bin": base64.b64decode(made["model"])})
    b.analog[wire] = 3400
    h.soft_reset_run_main()
    h.read_until("LED: ON", timeout=30)
    b.analog[wire] = 350
    h.read_until("LED: OFF", timeout=30)
    h.write(b"\x03")
    assert "Error" not in h.read_until(">>> ", timeout=5).decode("utf-8", "replace").replace("KeyboardInterrupt", "")
