"""The MicroPython Beginner Studio writes (src/beginner-studio/domain/pycodegen.js), run on the
simulated board with the tinkerbit library: every built-in template it fully supports must start,
loop with its sensors both idle and triggered, and stop on Ctrl-C without any error. Cloud
templates run on the TinkerBit firmware (Stage B) with the files Studio puts there: boot.py and
/config.json. So does everything Studio writes for the TinkerBit ESP32-S3, which also gets
projects with every part on every jack Studio lets it go into."""
import json
import os
import re
import shutil
import subprocess
import time

import pytest

from conftest import PROTO, always_model, gpio, library_files, load_board_map, read

# Test values only, like test_cloud.py: never a real network or device key.
CLOUD_CONFIG = {
    "wifi_ssid": "test-ssid",
    "wifi_password": "not-a-real-password",
    "host": "test.mosquitto.org",
    "port": 8886,
    "ws_port": 8081,
    "device_id": "proto-001",
    "token": "not-a-real-token",
}

REPO = os.path.dirname(os.path.dirname(PROTO))
NODE = shutil.which("node")


def _programs(board):
    if not NODE:
        return {}
    out = subprocess.run([NODE, os.path.join(PROTO, "tools", "studio_python.js"), board],
                         cwd=REPO, capture_output=True, timeout=120)
    if out.returncode:
        raise RuntimeError(out.stderr.decode("utf-8", "replace"))
    return json.loads(out.stdout.decode("utf-8"))


PROGRAMS = _programs("maker-esp32")
RUNNABLE = sorted(k for k, v in PROGRAMS.items() if not v["gaps"] and not k.startswith("extra-"))
S3_PROGRAMS = _programs("tinkerbit-s3")
S3_RUNNABLE = sorted(k for k in S3_PROGRAMS if not k.startswith("extra-recorder-"))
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


def start_board(make_board, chip="esp32", cloud=False):
    """A board waiting for files, and the ones Studio puts on it before any program."""
    # The S3 always has our firmware: MicroPython alone has no jack map for it.
    ours = cloud or chip == "esp32s3"
    b, h = make_board(firmware="stage_b" if ours else "stage_a", chip=chip)
    h.read_until(">>> ")
    h.enter_raw()
    return b, h, {"/boot.py": read("boot.py")} if ours else library_files(with_main=False)


def run_program(make_board, code, chip="esp32"):
    """Upload a program, run its loop with the sensors triggered and idle, stop it."""
    cloud = "from tinkerbit import cloud" in code
    b, h, files = start_board(make_board, chip, cloud)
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
    wires = [g for j in load_board_map(chip).JACKS.values() if j["kind"] in ("io", "analog", "button")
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
        assert "not-a-real-password" not in out and "not-a-real-token" not in out
    # The loop ran: something printed after the program's own setup lines.
    loop_lines = [l for l in out.splitlines() if l and "ready" not in l and "Traceback" not in l]
    assert len(loop_lines) > 3, out[-800:]
    return out


@needs_node
def test_every_template_is_valid_python():
    assert len(PROGRAMS) > 50
    for tid, p in PROGRAMS.items():
        compile(p["code"], tid, "exec")


@needs_node
def test_most_templates_need_nothing_missing():
    assert len(RUNNABLE) > len(PROGRAMS) / 2


@needs_node
@pytest.mark.parametrize("tid", RUNNABLE)
def test_template_runs_on_the_board(make_board, tid):
    run_program(make_board, PROGRAMS[tid]["code"])


@needs_node
def test_s3_programs_use_every_jack_a_part_can_go_into():
    assert not [tid for tid, p in S3_PROGRAMS.items() if p["gaps"]]
    used = set(re.findall(r'tinkerbit\.(\w+)\("(\w+)"\)', "\n".join(p["code"] for p in S3_PROGRAMS.values())))
    on_d = ("Relay", "Buzzer", "Servo", "DHT11", "Ultrasonic", "Obstacle", "Light", "Flame")
    assert {(part, jack) for part in on_d for jack in ("D1", "D2", "D3")} <= used
    assert {(part, jack) for part in ("Soil", "Gas") for jack in ("A1", "A2")} <= used
    assert {(part, jack) for part in ("Oled", "Motion") for jack in ("I2C1", "I2C2")} <= used
    assert {("Motors", "MD"), ("Ble", "ESP"), ("Led", "USR"), ("Button", "BTN")} <= used


@needs_node
@pytest.mark.parametrize("tid", S3_RUNNABLE)
def test_s3_program_runs_on_the_board(make_board, tid):
    run_program(make_board, S3_PROGRAMS[tid]["code"], chip="esp32s3")


@needs_node
def test_s3_reads_two_distance_sensors(make_board):
    out = run_program(make_board, S3_PROGRAMS["extra-two-distance"]["code"], "esp32s3")
    assert "HC-SR04 1 cm=" in out and "HC-SR04 2 cm=" in out


@needs_node
def test_hc05_project_talks_at_9600_and_safe_mode_gets_the_board_back(make_board):
    p = PROGRAMS["extra-hc05-echo"]
    assert not p["gaps"]
    b, h = make_board()
    h.read_until(">>> ")
    h.enter_raw()
    files = library_files(with_main=False)
    files["/main.py"] = p["code"]
    h.install_files(files)
    b.time_scale = 0.05
    h.soft_reset_run_main()
    # Everything the program prints comes after the switch to 9600, the monitor's rate.
    b.set_host_baud(9600)
    out = h.read_until("HC-05: no data\r\n", timeout=5).decode("utf-8", "replace")
    assert "TinkerBit Beginner ready" in out and "HC-05 ready on UART at 9600 baud" in out
    h.write(b"hello\n")
    out = h.read_until("got it\r\n", timeout=5).decode("utf-8", "replace")
    assert "HC-05 RX=hello" in out
    assert b.pins[gpio("D13")]["value"] == 1
    # Ctrl-C is data for the HC-05 now; Upload gets the board back with a reset plus safe mode.
    h.write(b"\x03")
    time.sleep(0.3)
    b.set_host_baud(115200)
    assert h.recover()
    h.read_until(">>> ")
    assert b.uart_baud == 115200


@needs_node
@pytest.mark.parametrize("chip,kind,sig,n", [
    ("esp32", "motion", "motion:mpu6050+py", 24),
    ("esp32", "sensors", "sensors:distance+motionSeen+soundLevel+py", 3),
    ("esp32s3", "motion", "motion:mpu6050+py", 24),
])
def test_studio_edge_ai_recorder_streams_examples(make_board, chip, kind, sig, n):
    """The recorder Studio puts on the board while a student teaches the AI (Magic Wand and
    Room Mood parts): it says hello with the signature the Edge AI page expects, then examples."""
    programs = S3_PROGRAMS if chip == "esp32s3" else PROGRAMS
    code = programs["extra-recorder-%s" % kind]["code"]
    assert "while True" not in code and "cloud" not in code
    b, h, files = start_board(make_board, chip)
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
