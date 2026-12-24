# Quick presses of a button. A program looks at its button once per round, and while it waits or
# blinks, a tap is over before the next look. Here a timer looks 50 times a second and keeps a press
# the program has not seen yet; pressed() then says True once for it.
# Studio writes this file to /lib and boot.py starts it, because the firmware's own library does
# not do this.
import machine
from tinkerbit import Button

WATCH_MS = 20

_setup = Button._setup
_down = Button.pressed
_buttons = []


def _watch(_):
    for b in _buttons:
        if b._busy:
            continue  # the program is looking at it right now
        if not _down(b):
            b._looks = 0
            b._told = False
        elif b._looks < 2:
            b._looks += 1
            # Twice in a row: one odd look is not a press.
            if b._looks == 2 and not b._told:
                b._kept = True


def _start(self):
    _setup(self)
    self._busy = self._told = self._kept = False
    self._looks = 0
    if not _buttons:
        machine.Timer(1, mode=machine.Timer.PERIODIC, period=WATCH_MS, callback=_watch)
    _buttons.append(self)


def _pressed(self):
    self._busy = True
    down = _down(self)
    kept = self._kept
    self._kept = False
    if down:
        self._told = True  # the program knows about this press, so it is not kept as well
    self._busy = False
    return down or kept


Button._setup = _start
Button.pressed = _pressed
