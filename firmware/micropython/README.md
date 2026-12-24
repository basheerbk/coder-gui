# TinkerBit firmware: MicroPython for the TinkerBit ESP32-S3

What runs on the board when a student presses Upload in Beginner Studio: MicroPython with the kit
library built in. This folder also has a simulated board for the tests, and a test page for a real
one. It began as a prototype on the older board (Maker ESP32, classic ESP32); that board's results
stay in [RESULTS.md](RESULTS.md), and its code is in the git history before 2026-12-23.

## What is here

| Path | What it is |
|---|---|
| `lib/tinkerbit/board.py` | The board's jack map: GPIO numbers, which part goes on which jack, and the words for error messages. Studio's copy is `src/beginner-studio/domain/board.js`; `board.test.jsx` checks that they agree. |
| `lib/tinkerbit/__init__.py` | The `tinkerbit` library (parts, jack ownership, friendly errors, `info()`). |
| `lib/tinkerbit/cloud.py` | Cloud API (`begin/set/send/alert/switch/slider/connected/status/end`). |
| `lib/ssd1306.py` | OLED driver, vendored from micropython-lib (MIT). |
| `tbai.py` | Edge AI on the board. Studio writes it to `/lib/tbai.py`; it is not frozen into the firmware yet. |
| `tbbutton.py` | Keeps a quick press of a button that comes while the program waits. Studio writes it to `/lib/tbbutton.py` and `boot.py` starts it. |
| `tbclock.py` | The board's clock, for the Cloud. Studio writes it to `/lib/tbclock.py` and `boot.py` starts it. |
| `boot.py` | Motor pins LOW at boot; button modules on D1–D3 for the first S3 firmware (library 0.3.0); serial safe mode (`TB_SAFE`) on stock MicroPython. |
| `main.py` | Default program: short blink, `info()`, exits within 1 s. |
| `index.html` | Single-file test page: Web Serial transport, raw REPL, Upload, Live, Stop, Recover, firmware install, checks 3, 5 and 6. |
| `checks/` | Board-side programs for checks 1 and 2. |
| `firmware/` | Docker build script, the board definition `TINKERBIT_S3`, freeze manifest, frozen `_boot.py`, C modules `tbsys` (ADC sampler, safe mode) and `tbcloud` (esp-mqtt). |
| `sim/` | CPython board simulator, host-side protocol helper, WebSocket bridge for Playwright. |
| `tests/` | pytest (library, simulator, cloud, checks, Studio programs) and Playwright (`tests/e2e/`). `tests/bench/` is a made-up board that has a jack for every part of the library. |
| `tools/studio_python.js` | Prints the MicroPython Beginner Studio writes for every ready-made project (JSON), for `tests/test_studio_programs.py`. |
| `config.example.json` | Template for `/config.json` on the board (Cloud credentials). Placeholders only. |

"Stage A" in the tests and in RESULTS.md means stock MicroPython with the library copied to `/lib`.
"Stage B" means our firmware. Only Stage B exists for this board; the simulator still knows both.

## Get the firmware

Studio ships it as `static/firmware/tinkerbit-esp32s3-v1.24.1.bin` and installs it with **Update
board**. To make a new one:

- **On GitHub (no Docker).** Every push to `esp32-s3` builds it. Once this workflow is on `main`, any
  branch can be built: Actions > "Beginner Studio and MicroPython" > Run workflow > tick "Build
  firmware". Open the run while signed in to GitHub, download `tinkerbit-firmware-s3` under
  Artifacts, and unzip it.
- **With Docker** (on Windows: Docker Desktop, then run the script from WSL or Git Bash):

  ```
  cd firmware/micropython/firmware
  ./build.sh
  ```

  The script uses the pinned `espressif/idf:v5.2.2` image, clones MicroPython `v1.24.1`, and builds
  the board `TINKERBIT_S3` with `FROZEN_MANIFEST=manifest.py` and
  `USER_C_MODULES=cmodules/micropython.cmake`. Output: `firmware/build/tinkerbit-stage-b-esp32s3.bin`
  and `size-esp32s3.txt` (image and partition usage).

A new firmware for students also needs its SHA-256 in `src/beginner-studio/domain/board.js`.

## Flash it by hand

The test page does it (Connect; when no MicroPython answers it shows the "Install TinkerBit
firmware" box). With esptool the file is **written at `0x0`**:

```
python -m pip install esptool
python -m esptool --chip esp32s3 --port COM5 erase_flash
python -m esptool --chip esp32s3 --port COM5 write_flash 0x0 tinkerbit-stage-b-esp32s3.bin
```

Replace `COM5` with your port. If it cannot connect, hold BOOT, press RESET once and let go of BOOT.
Afterwards press RESET on its own: a board that started with BOOT held keeps waiting for an install.

The board has no USB-serial chip. The firmware uses the chip's own USB Serial/JTAG (TinyUSB is off),
so the port keeps the same identity (303A:1001) while a program runs and while flashing.

**First test of a new board or firmware**, on the test page in Chrome:

1. Install the firmware, then Connect. The header must say `TinkerBit ESP32-S3`.
2. Run the default program: the USR light blinks.
3. Press RESET, then unplug and replug the cable. Each time Connect must work again.
4. Hardware checks > **Check 3** (safe mode 10 of 10), then **Check 6** (100 uploads in a row,
   10 of them ended by a hard reset). Copy the report into RESULTS.md.

## Use the test page

Web Serial needs desktop Chrome or Edge and a secure origin; `localhost` counts. The page
loads the library files with `fetch`, so serve the folder instead of opening the file:

```
cd firmware/micropython
python -m http.server 8000
```

Open <http://localhost:8000/>.

1. **Connect.** The picker only lists ESP32 boards with a USB port of their own. If nothing is
   listed, try a data cable (charge-only cables are common). If the port is busy, close
   Arduino IDE, Thonny, PuTTY and other TinkerBit tabs. After the first pick the page
   reconnects by itself (`getPorts()` and the `connect` event).
2. **Install library.** Only for a board with stock MicroPython; the TinkerBit firmware has it built in. Writes `/lib/tinkerbit/__init__.py`, `board.py`,
   `/lib/ssd1306.py` and `/boot.py`, and `/main.py` only if the board has none. Every
   file goes through `<path>.tmp` and a rename, so a cut cable never leaves half a file;
   stale `.tmp` files are removed on the next connect.
3. **Run** executes the editor contents through the raw REPL and streams the output.
   Nothing is saved; a reset forgets it.
4. **Upload** writes the editor contents to `/main.py` and soft-resets the board so it
   runs on its own.
5. **Live** runs one line at a time (`tinkerbit.Led('USR').on()`); expressions print
   their value.
6. **Stop** sends Ctrl-C, then runs `tinkerbit.stop_all()` so motors, servos, tones,
   pumps and the Cloud connection stop too (Ctrl-C alone leaves PWM running). If the
   board does not answer within 1 s it does Recover.

Options: the transfer mode and the file encoding. The defaults were the fastest on the older
board (at 115200 baud): the plain raw REPL with no pause between writes, and base64 (about
30 % smaller on the wire than hex). Raw-paste and chunked (256 bytes then an 8 ms pause)
are still there for comparison. URL parameters: `?recoverMs=2500` (how long Recover sends
`TB_SAFE`) and `?chunk=2048` (bytes per write command).

## Safe mode and recovery

The BOOT button is the kit's push button, so the kit cannot rely on it to stop a program. Instead,
after every reset the board listens on the serial line for `TB_SAFE\n`:

- On our firmware the frozen `_boot.py` listens for 300 ms before the filesystem `boot.py` runs. On
  `TB_SAFE` it prints `TB_SAFE_OK` and switches the board to the raw REPL, so `main.py` is skipped. A
  broken `boot.py` still runs (see RESULTS.md).
- On stock MicroPython `boot.py` listens for 300 ms. On `TB_SAFE` it prints `TB_SAFE_OK` and raises,
  which makes MicroPython skip `main.py`.

`boot.py` drives the motor pins LOW before anything else, in safe mode too. **Recover** on the page
does: hard reset (RTS, with DTR set again after it, because Windows passes RTS on only then), send
`TB_SAFE` every 50 ms for `recoverMs` (default 2500 ms; the spec's 500 ms is shorter than the boot of
the older board), wait for `TB_SAFE_OK`, then enter the raw REPL. From there, Upload a fixed
`main.py`.

If Recover fails (no MicroPython), install the firmware again with the page or with esptool.

## Cloud credentials (check 1)

Cloud reads everything from `/config.json` on the board; nothing goes in `main.py` or in
the serial log. Copy `config.example.json`, fill in your WiFi, and keep the test broker
(`test.mosquitto.org`, MQTT over TLS on 8886 with a Let's Encrypt certificate, WSS
fallback on 8081). Do not point it at production `api.tinkerbit.io`.

The board speaks the production protocol: it logs in with `device_id` as the user name
and `token` as the password (leave it empty on the test broker), publishes on
`tb/<device_id>/telemetry|status|ack|alert`, and listens on `tb/<device_id>/state/#`.
`interval_sec` (default 10) and `min_interval_sec` (default 5) work like the Studio's
Cloud settings. `utc` is the time of the upload: year, month, day, hour, minute, second.

**The clock.** The board has no battery for it, so after a power cut it says 1 January 2000, and
MicroPython refuses a certificate that is not valid yet. `tbclock.py` starts the clock from `utc`.
When the server's certificate was renewed after that, the board is refused once, reads the time
from the `Date` line of `http://<host>/`, and gets in on the next try. A network that blocks
port 80 needs a new upload then. Without `tbclock.py` a board never connects.

```python
from tinkerbit import cloud
cloud.begin()                 # prints "Cloud: ..." lines, which Studio reads
cloud.set("temp", 21.5)       # sent on the interval, even while the program sleeps
cloud.send({"moving": True})  # set, then send as soon as the minimum gap allows
cloud.alert("Too hot")        # at most one every 10 s, kept until online
cloud.switch(1), cloud.slider(2)  # dashboard controls, with failsafe values when offline
```

Stop (and `tinkerbit.stop_all()`) ends the Cloud connection and publishes `offline`.

Copy the file with mpremote while the page is disconnected:

```
python -m pip install mpremote
mpremote connect COM5 fs cp config.json :/config.json
```

Do not commit your filled-in `config.json`.

## Run the tests

Simulation only; no board needed.

```
cd firmware/micropython
python -m pip install pytest
python -m pytest tests -q

npm install
npx playwright install chrome   # once, if Chrome is not installed
npx playwright test
```

`tests/test_studio_programs.py` needs Node and the repo's `node_modules` (it runs
`tools/studio_python.js`); it is skipped when `node` is missing and takes a few
minutes.

Playwright starts `sim/bridge.py` itself (page on port 8796, WebSocket on 8795; set
`TB_HTTP_PORT` to move both). The bridge serves this folder and connects a fake
`navigator.serial` in the page to the CPython board simulator. To run it by hand:
`python sim/bridge.py --http-port 8796 --ws-port 8795 --firmware stage_a`.
