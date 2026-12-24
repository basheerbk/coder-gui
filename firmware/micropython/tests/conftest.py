import importlib.util
import os
import sys

import pytest

HERE = os.path.dirname(os.path.abspath(__file__))
PROTO = os.path.dirname(HERE)
sys.path.insert(0, os.path.join(PROTO, "sim"))
# Loading a board.py must not leave __pycache__ next to it.
sys.dont_write_bytecode = True

from board_sim import Board  # noqa: E402
from host import Host  # noqa: E402


BOARD_PY = "lib/tinkerbit/board.py"
# A made-up board with a jack of every sort the TinkerBit ESP32-S3 does not have.
BENCH = os.path.join(HERE, "bench")
BENCH_PY = "tests/bench/tinkerbit/board.py"


def load_board_map(rel):
    spec = importlib.util.spec_from_file_location("tb_board_map_%d" % len(rel), os.path.join(PROTO, rel))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


BOARD_MAP = load_board_map(BOARD_PY)
BENCH_MAP = load_board_map(BENCH_PY)


def gpio(jack, role="sig"):
    """GPIO number of a jack, read from board.py (the only file allowed to hold them)."""
    return BOARD_MAP.pin(jack, role)


def bench_gpio(jack, role="sig"):
    return BENCH_MAP.pin(jack, role)


def read(rel):
    with open(os.path.join(PROTO, rel), encoding="utf-8") as f:
        return f.read()


LIBRARY_MODULES = ("__init__", "board", "rc522", "max30102", "ble")


def boot_files():
    """What Studio puts on every board, because the library in its firmware is older than these."""
    return {path: read(name) for path, name in (
        ("/boot.py", "boot.py"), ("/lib/tbbutton.py", "tbbutton.py"), ("/lib/tbclock.py", "tbclock.py"))}


def library_files(with_main=True, board_py=BOARD_PY):
    files = {"/lib/tinkerbit/%s.py" % m: read("lib/tinkerbit/%s.py" % m) for m in LIBRARY_MODULES}
    files["/lib/tinkerbit/board.py"] = read(board_py)
    files.update({
        "/lib/ssd1306.py": read("lib/ssd1306.py"),
        # Edge AI is not frozen into the firmware yet: Studio writes it as a file.
        "/lib/tbai.py": read("tbai.py"),
    })
    files.update(boot_files())
    if with_main:
        files["/main.py"] = read("main.py")
    return files


def model_bytes(k, mean, scale, rows, y, limit, things):
    """An /ai_model.bin the way Studio writes it (aiModelBytes in aiPython.js, tbai.HEAD)."""
    import struct
    nf = len(mean)
    out = struct.pack("<4sBBHHBBf", b"TBAI", 1, k, nf, len(rows), things, 0, limit)
    out += struct.pack("<%df" % nf, *mean) + struct.pack("<%df" % nf, *scale)
    for row in rows:
        out += struct.pack("<%df" % nf, *row)
    return out + bytes(y)


def always_model(nf, answer=1, things=2):
    """A model whose every answer is `answer`: one example, a limit nothing can pass."""
    return model_bytes(1, [0.0] * nf, [1.0] * nf, [[0.0] * nf], [answer], 1e30, things)


@pytest.fixture
def make_board(tmp_path):
    boards = []

    def make(firmware="stage_a", boot_ms=50, power=True, jack_map=None):
        b = Board(str(tmp_path / ("flash%d" % len(boards))), firmware=firmware, boot_ms=boot_ms, jack_map=jack_map)
        h = Host(b)
        boards.append(b)
        if power:
            b.power_on()
        return b, h

    yield make
    for b in boards:
        b.shutdown()


def _with_library(make_board, board_py):
    b, h = make_board()
    h.read_until(">>> ")
    h.enter_raw()
    h.install_files(library_files(with_main=False, board_py=board_py))
    return b, h


@pytest.fixture
def board(make_board):
    """Stage A board with the TinkerBit library installed, sitting in the raw REPL."""
    return _with_library(make_board, BOARD_PY)


@pytest.fixture
def bench(make_board):
    """The same for the made-up board."""
    return _with_library(make_board, BENCH_PY)
