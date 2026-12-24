# TinkerBit boot.py.
# 1. Relays off (active-low outputs driven HIGH), motors off and the last program's pumps, locks and
#    buzzers LOW, as early as possible. Only board.py is read here: importing the whole
#    library would mean compiling it on every boot.
# 2. Serial safe mode (Stage A, stock MicroPython): if "TB_SAFE\n" arrives within SAFE_MS,
#    skip main.py. MicroPython only runs main.py when boot.py finishes without an
#    exception, so raising here is how main.py gets skipped. Stage B firmware does this in
#    frozen _boot.py instead.
# 3. A button module on a D jack, for boards whose firmware has library 0.3.0 frozen in. It knows
#    the button only as BOOT. Remove this once the firmware in Studio has a newer library.
# 4. The clock, on a board with Cloud settings (tbclock.py says why).
SAFE_MS = 300


def _tb_relays_off():
    from machine import Pin

    ns = {}
    try:
        with open("/lib/tinkerbit/board.py") as f:
            exec(f.read(), ns)
        jacks, safe_high, safe_low = ns["JACKS"], ns["SAFE_HIGH"], ns.get("SAFE_LOW", ())
    except OSError:
        from tinkerbit import board  # frozen in Stage B firmware

        jacks, safe_high = board.JACKS, board.SAFE_HIGH
        safe_low = getattr(board, "SAFE_LOW", ())  # firmware before library 0.3.0 has none
    for names, level in ((safe_high, 1), (safe_low, 0)):
        for name in names:
            for gpio in jacks[name]["pins"].values():
                Pin(gpio, Pin.OUT, value=level)
    # Pumps, locks and buzzers the last program used (the library writes this file).
    try:
        import json

        with open("/tb_boot.json") as f:
            keep_off = json.load(f).get("off", [])
    except (OSError, ValueError):
        keep_off = []
    for name in keep_off:
        spec = jacks.get(name)
        if spec and spec["kind"] == "io":
            Pin(spec["pins"]["sig"], Pin.OUT, value=0)


def _tb_safe(window_ms):
    import select
    import sys
    import time

    poll = select.poll()
    poll.register(sys.stdin, select.POLLIN)
    end = time.ticks_add(time.ticks_ms(), window_ms)
    seen = ""
    while time.ticks_diff(end, time.ticks_ms()) > 0:
        if not poll.poll(10):
            continue
        seen = (seen + sys.stdin.read(1))[-16:]
        if "TB_SAFE\n" in seen:
            # The page keeps sending TB_SAFE until it sees TB_SAFE_OK: answer first, then
            # swallow the repeats so they do not reach the REPL as typed text.
            print("TB_SAFE_OK")
            quiet = time.ticks_ms()
            give_up = time.ticks_add(quiet, 1000)
            while time.ticks_diff(time.ticks_ms(), quiet) < 150 and time.ticks_diff(give_up, time.ticks_ms()) > 0:
                if poll.poll(10):
                    sys.stdin.read(1)
                    quiet = time.ticks_ms()
            return True
    return False


def _tb_button_on_d():
    import time

    import micropython
    import tinkerbit
    from machine import Pin

    uses, button = tinkerbit.board.USES, tinkerbit.Button
    jack, where, kinds = uses["button"]
    if "io" in kinds:
        return

    # The same as _to_gnd and Button in library 0.4.0, which say how it works.
    @micropython.viper
    def to_gnd(gpio: int, look: int, bit: int) -> int:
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

    def level(self):
        now = self._pin.value()
        return -to_gnd(*self._wire) if self._wire and not now else now

    def setup(self):
        gpio = self._gpio()
        self._pin = Pin(gpio, Pin.IN, Pin.PULL_UP)
        self._wire = None
        self._released = 1
        if self.jack != jack:
            high = gpio > 31
            self._wire = (0x60004000 + 12 * high, 0x6000403C + 4 * high, 1 << (gpio & 31))
            time.sleep_ms(10)
            self._released = level(self)

    button._setup = setup
    button.pressed = lambda self: level(self) != self._released
    uses["button"] = (jack, where + ", D1, D2 or D3", kinds + ("io",))


try:
    _tb_relays_off()
except Exception as e:
    print("TB_BOOT relays:", e)

try:
    # TinkerBit firmware (Stage B): frozen _boot.py already listened for TB_SAFE.
    import tbsys

    _tb_check = False
except ImportError:
    _tb_check = True

if _tb_check and _tb_safe(SAFE_MS):
    raise Exception("TB_SAFE: main.py skipped")
if not _tb_check:
    try:
        _tb_button_on_d()
    except Exception as e:
        print("TB_BOOT button:", e)
    try:
        import tbbutton

        del tbbutton
    except Exception as e:
        print("TB_BOOT taps:", e)
    try:
        import tbclock

        tbclock.start()
        del tbclock
    except Exception as e:
        print("TB_BOOT clock:", e)
del _tb_relays_off, _tb_safe, _tb_button_on_d, _tb_check
