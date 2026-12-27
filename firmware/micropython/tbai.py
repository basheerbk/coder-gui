# TinkerBit Edge AI on the board. Beginner Studio writes this file to /lib/tbai.py.
#
# It does on MicroPython what the Arduino Edge AI code did (aiFirmware.js in the Studio):
#   - capture one example: a move from the MPU6050 (Motion) or a second of readings from the
#     wired sensors (Sensors)
#   - record(): stream examples to Studio as TBAI1 lines while the student teaches the AI
#   - Ai.ask(): name a new example with the examples Studio saved in /ai_model.bin, using the
#     same k-nearest-neighbours steps as the browser (knn.js), so "Try it" and the board agree
#   - Camera.ask(): ask Studio, over USB, what the laptop's camera sees
#
# Numbers live in array("f") buffers, never in lists, so a model of 160 examples costs about
# 15 KB instead of filling the heap with float objects.
import math
import select
import struct
import sys
import time
from array import array

NOTHING = 0  # nothing moved (Motion only)
NOT_SURE = 9  # too far from every example
MODEL = "/ai_model.bin"
MAGIC = b"TBAI"
VERSION = 1
# magic, version, k, features, examples, things, pad, limit
HEAD = "<4sBBHHBBf"
HEAD_SIZE = 16

_PRE = 20  # readings kept from just before a move starts (200 ms)
_WIN = 100  # readings in one move (1 s at 100 readings a second)
_START = 0.35  # how hard it must move for a move to start
_TICK_US = 10000


def _floats(n):
    # bytearray (not bytes) makes MicroPython copy raw zero bytes instead of iterating them.
    return array("f", bytearray(4 * n))


class Motion:
    """Moves made with a tinkerbit.Motion part: 24 numbers per move (average, spread, lowest
    and highest of each of the 6 axes, in g and degrees per second)."""

    kind = "motion"

    def __init__(self, part):
        self.part = part
        self.n = 24
        self.peak = 0.0
        self._ring = _floats(_PRE * 6)
        self._win = _floats(_WIN * 6)
        self._head = 0
        self._count = 0
        self._next = time.ticks_us()

    def _tick(self):
        # Waits for the next 10 ms slot.
        wait = time.ticks_diff(self._next, time.ticks_us())
        if wait > _TICK_US or wait < -2 * _TICK_US:
            self._next = time.ticks_us()
            wait = 0
        if wait > 0:
            time.sleep_us(wait)
        self._next = time.ticks_add(self._next, _TICK_US)

    def capture(self, f, wait_ms):
        """Waits up to wait_ms for a move, then keeps 1 s of it (200 ms from just before it
        started). Returns 1 with f filled in, 0 if nothing moved in time, -1 if the sensor is
        missing."""
        start = time.ticks_ms()
        ring = self._ring
        while True:
            self._tick()
            v = self.part._sample()
            if v is None:
                self._count = 0
                return -1
            g = math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2])
            spin = math.sqrt(v[3] * v[3] + v[4] * v[4] + v[5] * v[5])
            # How hard it is moving: how far from still (1 g), plus how fast it turns.
            jolt = abs(g - 1.0) + spin / 300.0
            if jolt > self.peak:
                self.peak = jolt
            at = self._head * 6
            for a in range(6):
                ring[at + a] = v[a]
            self._head = (self._head + 1) % _PRE
            if self._count < _PRE:
                self._count += 1
            if self._count == _PRE and jolt > _START:
                break
            if time.ticks_diff(time.ticks_ms(), start) >= wait_ms:
                return 0
        win = self._win
        for i in range(_PRE):
            src = ((self._head + i) % _PRE) * 6
            for a in range(6):
                win[i * 6 + a] = ring[src + a]
        for i in range(_PRE, _WIN):
            self._tick()
            v = self.part._sample()
            if v is None:
                self._count = 0
                return -1
            for a in range(6):
                win[i * 6 + a] = v[a]
        self._count = 0
        self._features(f)
        return 1

    def _features(self, f):
        win = self._win
        for a in range(6):
            total = 0.0
            sq = 0.0
            lo = win[a]
            hi = win[a]
            for i in range(_WIN):
                x = win[i * 6 + a]
                total += x
                sq += x * x
                if x < lo:
                    lo = x
                if x > hi:
                    hi = x
            mean = total / _WIN
            spread = sq / _WIN - mean * mean
            f[a * 4] = mean
            f[a * 4 + 1] = math.sqrt(spread) if spread > 0 else 0.0
            f[a * 4 + 2] = lo
            f[a * 4 + 3] = hi


class Sensors:
    """Moments the wired sensors notice together. read(v) fills v with one look at every
    sensor (Studio writes that function for the parts on the board); an example is the
    average of 5 looks over about a second."""

    kind = "sensors"

    def __init__(self, read, n):
        self.read = read
        self.n = n
        self.peak = 0.0
        # Kept between looks, so a sensor that cannot answer right now keeps its last value.
        self._v = _floats(n)

    def capture(self, f, wait_ms=0):
        n = self.n
        v = self._v
        for i in range(n):
            f[i] = 0.0
        for _ in range(5):
            self.read(v)
            for i in range(n):
                f[i] += v[i]
            time.sleep_ms(150)
        for i in range(n):
            f[i] /= 5
        return 1


def span(part, ms=30):
    """How loud: the gap between the highest and lowest raw reading of an analog part (the
    microphone) over ms milliseconds, 0-4095."""
    adc = part._adc
    lo = 4095
    hi = 0
    end = time.ticks_add(time.ticks_ms(), ms)
    try:
        while time.ticks_diff(end, time.ticks_ms()) > 0:
            x = adc.read_u16() >> 4
            if x < lo:
                lo = x
            if x > hi:
                hi = x
    except OSError:
        # A ports are off while WiFi is on; Studio never pairs the mic with Cloud.
        return 0
    return hi - lo if hi >= lo else 0


def _say_example(f, n):
    print("TBAI1,F," + ",".join("%.4f" % f[i] for i in range(n)))


def record(capture, sig):
    """The Edge AI recorder: streams examples to Studio while the student teaches the AI.
    Never returns; the next Upload puts the student's program back."""
    hello = "TBAI1,H,%s,%s,%d" % (capture.kind, sig, capture.n)
    f = _floats(capture.n)
    said = None
    while True:
        now = time.ticks_ms()
        if said is None or time.ticks_diff(now, said) >= 2000:
            said = now
            print(hello)
        if capture.kind == "motion":
            got = capture.capture(f, 200)
            if got < 0:
                print("TBAI1,E,no_sensor")
                time.sleep_ms(1000)
                continue
            level = capture.peak / _START * 50
            capture.peak = 0.0
            print("TBAI1,L,%d" % min(100, int(level)))
            if got > 0:
                _say_example(f, capture.n)
        else:
            capture.capture(f)
            _say_example(f, capture.n)


class Model:
    """The examples Studio saved: means and scales to standardise a new example, the
    standardised examples, and which thing each one is (1-based)."""

    def __init__(self, k, nf, ne, things, limit, mean, scale, x, y):
        self.k = k
        self.nf = nf
        self.ne = ne
        self.things = things
        self.limit = limit
        self.mean = mean
        self.scale = scale
        self.x = x
        self.y = y
        self._z = _floats(nf)

    def classify(self, f):
        """The thing with the most votes among the k nearest examples (a tie goes to the
        nearest), or NOT_SURE when even the nearest one is far away."""
        nf = self.nf
        mean = self.mean
        scale = self.scale
        x = self.x
        z = self._z
        for i in range(nf):
            z[i] = (f[i] - mean[i]) * scale[i]
        k = self.k
        top_d = [0.0] * k
        top_y = [0] * k
        found = 0
        for n in range(self.ne):
            base = n * nf
            d = 0.0
            for i in range(nf):
                g = x[base + i] - z[i]
                d += g * g
            if found < k or d < top_d[found - 1]:
                if found < k:
                    at = found
                    found += 1
                else:
                    at = k - 1
                while at > 0 and top_d[at - 1] > d:
                    top_d[at] = top_d[at - 1]
                    top_y[at] = top_y[at - 1]
                    at -= 1
                top_d[at] = d
                top_y[at] = self.y[n]
        if not found or math.sqrt(top_d[0]) > self.limit:
            return NOT_SURE
        best = top_y[0]
        best_votes = 0
        for a in range(found):
            votes = 0
            for b in range(found):
                if top_y[b] == top_y[a]:
                    votes += 1
            if votes > best_votes:
                best = top_y[a]
                best_votes = votes
        return best


def _read_exact(fh, buf, size):
    got = fh.readinto(buf)
    return got == size


def load(path=MODEL):
    """The model Studio wrote at Upload, or None when there is none or it is unreadable."""
    try:
        fh = open(path, "rb")
    except OSError:
        return None
    try:
        head = fh.read(HEAD_SIZE)
        if len(head) != HEAD_SIZE:
            return None
        magic, version, k, nf, ne, things, _pad, limit = struct.unpack(HEAD, head)
        if magic != MAGIC or version != VERSION or not (k and nf and ne):
            return None
        mean = _floats(nf)
        scale = _floats(nf)
        x = _floats(ne * nf)
        y = bytearray(ne)
        if not (_read_exact(fh, mean, 4 * nf) and _read_exact(fh, scale, 4 * nf) and
                _read_exact(fh, x, 4 * ne * nf) and _read_exact(fh, y, ne)):
            return None
        return Model(k, nf, ne, things, limit, mean, scale, x, y)
    except (OSError, ValueError):
        return None
    finally:
        fh.close()


class Ai:
    """What the program asks: ai.ask() captures one example and names it. names[0] is
    "Nothing", then the things the AI was taught, in Studio's order."""

    def __init__(self, capture, names, path=MODEL):
        self.capture = capture
        self.names = names
        self.answer = NOTHING
        self.model = load(path)
        self._f = _floats(capture.n) if capture else None
        if self.model is None:
            print("Edge AI: no examples on the board yet - teach it in Studio, then press Upload")
        elif capture and self.model.nf != capture.n:
            print("Edge AI: the examples were recorded with other parts - record them again in Studio")
            self.model = None

    def name(self, answer):
        if answer < 0 or answer >= len(self.names):
            return "Not sure"
        return self.names[answer]

    def classify(self, f):
        return self.model.classify(f) if self.model else NOT_SURE

    def ask(self):
        """Motion waits up to 2 s for a move (Nothing when nothing moved); Sensors reads for
        about a second. Returns the answer and keeps it in ai.answer."""
        cap = self.capture
        if cap is None:
            self.answer = NOT_SURE
            time.sleep_ms(100)
            return self.answer
        f = self._f
        if cap.kind == "motion":
            got = cap.capture(f, 2000)
            if got < 0:
                self.answer = NOTHING
                time.sleep_ms(200)
                return self.answer
            self.answer = self.classify(f) if got else NOTHING
            if self.answer != NOTHING:
                print("Edge AI: " + self.name(self.answer))
        else:
            cap.capture(f)
            before = self.answer
            self.answer = self.classify(f)
            if self.answer != before:
                print("Edge AI: " + self.name(self.answer))
        return self.answer


class Camera:
    """The laptop is the board's eye: Studio looks through the camera and answers every ask()
    over USB. key names the things this program knows, so Studio can tell when they changed."""

    kind = "camera"
    GAP = 150  # ms between two questions, so a loop without a pause does not flood the laptop
    WAIT = 400  # ms for an answer; a later one counts for the next ask()
    KEEP = 3000  # ms the last answer still counts when no new one comes

    def __init__(self, key, names):
        self.key = key
        self.names = names
        self.answer = NOT_SURE
        # Where it is in the picture, 0-100: x from left to right, y from low to high, size from far to close.
        self.x = 50
        self.y = 50
        self.size = 0
        self._poll = select.poll()
        self._poll.register(sys.stdin, select.POLLIN)
        self._line = ""
        # Studio needs a moment after a start before it can answer.
        self._heard = time.ticks_add(time.ticks_ms(), 5000)
        self._asked = None
        self._quiet = False

    name = Ai.name

    def _read(self):
        # The newest answer that has arrived, or None.
        got = None
        while self._poll.poll(0):
            ch = sys.stdin.read(1)
            if not ch:
                break
            if ch in "\r\n":
                line, self._line = self._line, ""
                if line.startswith("TBAI1,A,"):
                    parts = line[8:].split(",")
                    if len(parts) in (1, 4) and all(p.isdigit() for p in parts):
                        got = int(parts[0])
                        if len(parts) == 4:
                            self.x, self.y, self.size = [min(100, int(p)) for p in parts[1:]]
            elif len(self._line) < 40:
                self._line += ch
        return got

    def ask(self):
        """What the camera sees now. Not sure while Studio is closed or its camera is off."""
        now = time.ticks_ms()
        if self._asked is not None:
            left = self.GAP - time.ticks_diff(now, self._asked)
            if 0 < left <= self.GAP:
                time.sleep_ms(left)
        got = self._read()
        self._asked = start = time.ticks_ms()
        print("TBAI1,Q," + self.key)
        # Nobody answered for a while: the rest of the program must not wait for it each time.
        wait = 50 if self._quiet else self.WAIT
        while time.ticks_diff(time.ticks_ms(), start) < wait:
            new = self._read()
            if new is not None:
                got = new
                break
            time.sleep_ms(2)
        now = time.ticks_ms()
        before = self.answer
        if got is not None:
            self._heard = now
            self._quiet = False
            self.answer = got
            # A program that only follows a hand has no names to tell.
            if got != before and len(self.names) > 1:
                print("Edge AI: " + self.name(got))
        elif time.ticks_diff(now, self._heard) > self.KEEP:
            self.answer = NOT_SURE
            self.size = 0
            if not self._quiet:
                self._quiet = True
                print("Edge AI: no camera - open this project in Studio and turn the camera on")
        return self.answer
