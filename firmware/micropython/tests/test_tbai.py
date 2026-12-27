"""Edge AI on the board (tbai.py), run inside the simulator the way Studio uses it."""
import json
import os
import re
import time

from conftest import HERE, always_model, library_files, model_bytes

FIXTURE = os.path.join(HERE, "fixtures", "knn_cases.json")
STILL = (0, 0, 16384)
# 1 g on X and Z: the jolt is |sqrt(2) - 1| = 0.41, past the 0.35 that starts a move.
MOVING = (16384, 0, 16384)


def run(h, code):
    out, err = h.exec_raw(code)
    assert err == "", err
    return out


def install(h, files):
    all_files = library_files(with_main=False)
    all_files.update(files)
    h.install_files(all_files)


def run_main(b, h, main, extra=None, scale=0.02):
    files = {"/main.py": main}
    files.update(extra or {})
    install(h, files)
    b.time_scale = scale
    h.soft_reset_run_main()


def stop(h):
    h.write(b"\x03")
    return h.read_until(">>> ", timeout=5).decode("utf-8", "replace")


def wait_for(h, token, timeout=30):
    """Output up to and including `token`. The simulator's clock is real time and short sleeps
    take about 15 ms on Windows, so a 1 s move can take a few real seconds here."""
    return h.read_until(token, timeout=timeout).decode("utf-8", "replace")


def test_board_and_browser_give_the_same_answers(board):
    b, h = board
    case = json.load(open(FIXTURE))
    install(h, {"/ai_model.bin": bytes.fromhex(case["model_hex"])})
    out = run(h, "import tbai\nm = tbai.load()\nprint(m.k, m.nf, m.ne, m.things)\n"
                 "print([m.classify(q) for q in %r])" % case["queries"])
    head, answers = out.strip().splitlines()[-2:]
    assert head == "3 6 36 3"
    assert json.loads(answers) == case["expected"]


def test_a_missing_or_broken_model_is_ignored(board):
    b, h = board
    good = bytes.fromhex(json.load(open(FIXTURE))["model_hex"])
    install(h, {"/bad_magic.bin": b"XXXX" + good[4:], "/short.bin": good[:40], "/old.bin": good[:4] + b"\x02" + good[5:]})
    out = run(h, "import tbai\nprint([tbai.load(p) is None for p in "
                 "('/nope.bin', '/bad_magic.bin', '/short.bin', '/old.bin')])")
    assert out.strip().splitlines()[-1] == "[True, True, True, True]"


def test_the_motion_recorder_streams_moves(make_board):
    b, h = make_board()
    h.read_until(">>> ")
    h.enter_raw()
    mpu = b.i2c_devices[0x68]
    mpu.accel = STILL
    run_main(b, h, "import tinkerbit\nimport tbai\nm = tinkerbit.Motion('I2C1')\n"
                   "tbai.record(tbai.Motion(m), 'motion:mpu6050+py')\n")
    # Still: a level line every capture and no examples.
    out = wait_for(h, "TBAI1,L,0\r\n")
    assert "TBAI1,F," not in out
    mpu.accel = MOVING
    out += wait_for(h, "TBAI1,F,")
    out += wait_for(h, "\r\n")
    out += stop(h)
    lines = [l for l in out.splitlines() if l.startswith("TBAI1,")]
    assert "TBAI1,H,motion,motion:mpu6050+py,24" in lines, out[-1500:]
    assert any(l.startswith("TBAI1,L,") for l in lines), out[-1500:]
    examples = [l for l in lines if l.startswith("TBAI1,F,")]
    assert examples, out[-1500:]
    f = [float(x) for x in examples[0].split(",")[2:]]
    assert len(f) == 24
    # The move keeps 200 ms from just before it started: 19 still readings (X = 0 g), then
    # the reading that started it and 80 more (X = 1 g). X: average 0.81, spread 0.39,
    # lowest 0, highest 1.
    assert abs(f[0] - 0.81) < 0.005 and abs(f[1] - 0.3923) < 0.005
    assert abs(f[2]) < 0.001 and abs(f[3] - 1.0) < 0.001
    # Z stays at 1 g the whole time; nothing turns.
    assert abs(f[8] - 1.0) < 0.001 and f[9] < 0.001
    assert all(abs(x) < 0.001 for x in f[12:])
    # The level shows how hard it moved: 0.41 / 0.35 * 50 = 59.
    assert "TBAI1,L,59" in lines


def test_the_recorder_says_when_the_motion_sensor_is_missing(make_board):
    b, h = make_board()
    h.read_until(">>> ")
    h.enter_raw()
    del b.i2c_devices[0x68]
    run_main(b, h, "import tinkerbit\nimport tbai\nm = tinkerbit.Motion('I2C1')\n"
                   "tbai.record(tbai.Motion(m), 'motion:mpu6050+py')\n")
    out = wait_for(h, "TBAI1,E,no_sensor")
    out += stop(h)
    assert "TBAI1,H,motion,motion:mpu6050+py,24" in out


def test_the_sensors_recorder_averages_five_looks(make_board):
    b, h = make_board()
    h.read_until(">>> ")
    h.enter_raw()
    main = ("import tbai\nn = [0]\n"
            "def read(v):\n    n[0] += 1\n    v[0] = n[0]\n    v[1] = 7\n"
            "tbai.record(tbai.Sensors(read, 2), 'sensors:a+b+py')\n")
    run_main(b, h, main)
    out = wait_for(h, "TBAI1,F,")
    out += wait_for(h, "TBAI1,F,")
    out += wait_for(h, "\r\n")
    out += stop(h)
    lines = [l for l in out.splitlines() if l.startswith("TBAI1,")]
    assert "TBAI1,H,sensors,sensors:a+b+py,2" in lines
    examples = [[float(x) for x in l.split(",")[2:]] for l in lines if l.startswith("TBAI1,F,")]
    # Looks 1..5 average 3, looks 6..10 average 8; the second reading is always 7.
    assert examples[:2] == [[3.0, 7.0], [8.0, 7.0]]


def test_ask_names_a_move_and_says_nothing_when_still(make_board):
    b, h = make_board()
    h.read_until(">>> ")
    h.enter_raw()
    mpu = b.i2c_devices[0x68]
    mpu.accel = STILL
    main = ("import tinkerbit\nimport tbai\nm = tinkerbit.Motion('I2C1')\n"
            "ai = tbai.Ai(tbai.Motion(m), ['Nothing', 'Wave', 'Circle'])\n"
            "while True:\n    print('answer', ai.ask())\n")
    run_main(b, h, main, {"/ai_model.bin": always_model(24, answer=2)})
    out = wait_for(h, "answer 0")
    mpu.accel = MOVING
    out += wait_for(h, "answer 2")
    out += stop(h)
    assert "Edge AI: Circle" in out


def test_ask_without_examples_is_not_sure_for_sensors_and_says_so(make_board):
    b, h = make_board()
    h.read_until(">>> ")
    h.enter_raw()
    main = ("import tbai\n"
            "def read(v):\n    v[0] = 1\n"
            "ai = tbai.Ai(tbai.Sensors(read, 1), ['Nothing', 'Empty', 'Someone here'])\n"
            "while True:\n    print('answer', ai.ask())\n")
    run_main(b, h, main)
    out = wait_for(h, "answer 9")
    out += stop(h)
    assert "Edge AI: no examples on the board yet" in out
    assert "Edge AI: Not sure" in out


def test_examples_for_other_parts_are_not_used(make_board):
    b, h = make_board()
    h.read_until(">>> ")
    h.enter_raw()
    main = ("import tbai\n"
            "def read(v):\n    v[0] = 1\n    v[1] = 2\n"
            "ai = tbai.Ai(tbai.Sensors(read, 2), ['Nothing', 'A', 'B'])\n"
            "print('model', ai.model)\n")
    run_main(b, h, main, {"/ai_model.bin": always_model(3)})
    out = h.read_until("model None", timeout=5).decode("utf-8", "replace")
    assert "recorded with other parts" in out


def test_k_nearest_votes_and_ties_go_to_the_nearest(board):
    b, h = board
    # One feature; examples at 0, 1, 2 (thing 1) and 3, 4 (thing 2); limit far away.
    rows = [[0.0], [1.0], [2.0], [3.0], [4.0]]
    model = model_bytes(3, [0.0], [1.0], rows, [1, 1, 1, 2, 2], 100.0, 2)
    install(h, {"/m.bin": model})
    # Three things, one example each: every vote is 1 to 1 to 1, so the nearest one wins.
    tie = model_bytes(3, [0.0], [1.0], [[0.0], [1.0], [2.0]], [1, 2, 3], 100.0, 3)
    install(h, {"/m.bin": model, "/tie.bin": tie})
    out = run(h, "import tbai\nm = tbai.load('/m.bin')\nt = tbai.load('/tie.bin')\n"
                 "print([m.classify([x]) for x in (0.1, 1.9, 3.6, 2.6)])\n"
                 "print([t.classify([x]) for x in (0.9, 1.6, -5)])")
    votes, ties = out.strip().splitlines()[-2:]
    # 1.9: nearest 2, 1 (thing 1) and 3 (thing 2): thing 1 wins 2 to 1.
    # 3.6: nearest 4, 3 (thing 2) and 2 (thing 1): thing 2 wins 2 to 1.
    # 2.6: nearest 3 (thing 2), 2 (thing 1) and 4 (thing 2): thing 2 wins 2 to 1.
    assert votes == "[1, 1, 2, 2]"
    # 0.9 is nearest to 1 (thing 2), 1.6 to 2 (thing 3), -5 to 0 (thing 1).
    assert ties == "[2, 3, 1]"


def test_span_measures_how_loud(board):
    b, h = board
    out = run(h, "import tinkerbit, tbai\nmic = tinkerbit.Mic('A1')\nprint(tbai.span(mic))")
    assert int(out.strip().splitlines()[-1]) >= 0


# ---------------- the laptop's camera ----------------

CAMERA = ("import tbai\nimport time\n"
          "ai = tbai.Camera('1a2b3c4d', ['Nothing', 'Thumbs up', 'Empty view'])\n"
          "while True:\n    print('answer', ai.ask())\n")


def test_the_camera_asks_studio_and_uses_its_answer(make_board):
    b, h = make_board()
    h.read_until(">>> ")
    h.enter_raw()
    run_main(b, h, CAMERA, scale=0.2)
    wait_for(h, "TBAI1,Q,1a2b3c4d")
    h.write(b"TBAI1,A,1\n")
    out = wait_for(h, "answer 1")
    assert "Edge AI: Thumbs up" in out
    # The last answer still counts while the next one is on its way, whatever else arrives.
    h.write(b"hello\nTBAI1,A,x\n" + b"z" * 300 + b"\n")
    assert "answer 9" not in wait_for(h, "answer 1") + wait_for(h, "answer 1")
    # Cut in two, and with Windows line ends.
    h.write(b"TBAI1,A")
    wait_for(h, "TBAI1,Q,")
    h.write(b",2\r\n")
    assert "Edge AI: Empty view" in wait_for(h, "answer 2")
    assert "Error" not in stop(h).replace("KeyboardInterrupt", "")


def test_the_camera_knows_where_it_is(make_board):
    b, h = make_board()
    h.read_until(">>> ")
    h.enter_raw()
    run_main(b, h, CAMERA.replace("print('answer', ai.ask())", "print('answer', ai.ask(), ai.x, ai.y, ai.size)"), scale=0.2)
    wait_for(h, "TBAI1,Q,")
    h.write(b"TBAI1,A,1,12,80,300\n")
    wait_for(h, "answer 1 12 80 100")
    # An answer without a place, or a broken one, leaves the place alone.
    h.write(b"TBAI1,A,2\nTBAI1,A,1,5,x,9\nTBAI1,A,1,5\n")
    wait_for(h, "answer 2 12 80 100")
    # The hand is gone: the place stays, the size is 0.
    h.write(b"TBAI1,A,0,12,80,0\n")
    assert "Edge AI: Nothing" in wait_for(h, "answer 0 12 80 0")
    stop(h)


def test_a_program_that_only_follows_is_quiet(make_board):
    b, h = make_board()
    h.read_until(">>> ")
    h.enter_raw()
    run_main(b, h, CAMERA.replace("['Nothing', 'Thumbs up', 'Empty view']", "['No hand']").replace("ai.ask())", "ai.ask(), ai.y)"), scale=0.2)
    wait_for(h, "TBAI1,Q,")
    h.write(b"TBAI1,A,0,50,50,0\n")
    out = wait_for(h, "answer 0 50")
    h.write(b"TBAI1,A,9,50,70,20\n")
    assert "Edge AI" not in out + wait_for(h, "answer 9 70")
    stop(h)


def test_the_camera_says_once_that_nobody_answers(make_board):
    b, h = make_board()
    h.read_until(">>> ")
    h.enter_raw()
    run_main(b, h, CAMERA, scale=0.02)
    out = wait_for(h, "Edge AI: no camera")
    assert set(re.findall(r"answer (\d+)", out)) <= {"9"}
    wait_for(h, "answer 9")
    # It comes back as soon as somebody answers.
    h.write(b"TBAI1,A,2\n")
    assert "no camera" not in wait_for(h, "answer 2")
    # Then nobody again: the old answer fades to Not sure, so a light does not stay on for ever.
    assert "answer 9" in wait_for(h, "Edge AI: no camera") + wait_for(h, "answer 9")
    stop(h)
