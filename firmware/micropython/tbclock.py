# The board's clock, for the Cloud. The board has no battery for it: after a power cut it says
# 1 January 2000, and then the server's certificate looks like it is not valid yet, so the board
# refuses to connect. Studio writes the time of the Upload in /config.json ("utc"), and start()
# sets the clock from it. A certificate that was renewed after that is still refused: _watch sees
# it and asks the server for the time.
# Studio writes this file to /lib and boot.py starts it, because the firmware's own cloud.py knows
# nothing about the clock.
import json

import machine

CONFIG = "/config.json"
REFUSED = 0x801A  # esp-tls: the server answered, but the secure connection failed
MONTHS = "JanFebMarAprMayJunJulAugSepOctNovDec"
WATCH_MS = 2000

_host = None
_rest = 0


def _now():
    t = machine.RTC().datetime()
    return t[:3] + t[4:7]


def _set(utc):
    y, month, d, h, m, s = utc
    machine.RTC().datetime((y, month, d, 0, h, m, s, 0))


def _server_time():
    """(year, month, day, hour, minute, second) in UTC, from the Date line of a web answer."""
    import socket

    s = socket.socket()
    try:
        s.settimeout(3)
        s.connect(socket.getaddrinfo(_host, 80)[0][-1])
        s.send(("HEAD / HTTP/1.0\r\nHost: %s\r\n\r\n" % _host).encode())
        text = ""
        while "\r\n\r\n" not in text and len(text) < 4096:
            part = s.recv(512)
            if not part:
                break
            text += part.decode()
    finally:
        s.close()
    for line in text.split("\r\n"):
        if line.lower().startswith("date:"):  # Date: Thu, 24 Dec 2026 15:38:26 GMT
            _, _, day, month, year, clock, _ = line.split()
            h, m, sec = clock.split(":")
            return int(year), MONTHS.index(month) // 3 + 1, int(day), int(h), int(m), int(sec)
    raise ValueError("no Date line")


def _watch(_):
    """Every 2 s, between the steps of the program. The server was just reached when this asks it
    for the time, so the program is not held up."""
    global _rest
    if _rest:
        _rest -= 1
        return
    import tbcloud

    st = tbcloud.status()
    if st[0] != 2 or st[3] != REFUSED:
        return
    try:
        _set(_server_time())
        print("Cloud: clock set")
        _rest = 1800  # an hour: if it is refused again, the clock is not the reason
    except Exception:
        _rest = 15


def start():
    """Called by boot.py. A board without Cloud settings keeps its clock as it is."""
    global _host
    try:
        with open(CONFIG) as f:
            cfg = json.load(f)
    except (OSError, ValueError):
        return
    _host = cfg.get("host")
    utc = cfg.get("utc")
    # Never back to an older upload: the clock may have come from the server since.
    if utc and tuple(utc) > _now():
        _set(utc)
    machine.Timer(0, mode=machine.Timer.PERIODIC, period=WATCH_MS, callback=_watch)
