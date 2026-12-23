# TinkerBit ESP32-S3 board in Beginner Studio: plan

Status: written 2026-12-23. Phases 1 and 2 are done (Phase 1 was checked on a real board); Phases 3 to 6 are not started.

Goal: a student with the new ESP32-S3 board picks it in Studio, wires parts, presses Upload and it works, including Cloud and Edge AI. Projects made for the Maker ESP32 keep working exactly as they do today.

Sources: `Schematic_tinkerbit_2026-12-23.pdf` (same parts and labels as the 2026-11-28 schematic), the module change report of 2026-12-11 (which says the main board is already fabricated), the Studio code, and the MicroPython v1.24.1 sources.

## The board

ESP32-S3-WROOM-1 N16R8: 16 MB flash, 8 MB octal PSRAM. USB-C goes straight to the chip (GPIO 19/20), with no CH340 or CP210x.

On every jack pin 1 is VCC (about 4.7 V) and pin 2 is GND.

| Jack | Pin 3 | Pin 4 | Pin 5 | Pin 6 | On the board |
|---|---|---|---|---|---|
| I2C1 | 8 SDA | 9 SCL | - | - | 10k pull-ups to VCC |
| I2C2 | 41 SDA | 42 SCL | - | - | 10k pull-ups to VCC, separate bus |
| D1 | 17 | 18 | - | - | 10k pull-downs |
| D2 | 14 | 21 | - | - | 10k pull-downs |
| D3 | 39 | 40 | - | - | 10k pull-downs |
| A1 | 1 | - | - | - | 1k + 100nF filter, ADC1 |
| A2 | 2 | - | - | - | 1k + 100nF filter, ADC1 |
| MIC | 4 SCK | 5 WS | 6 SD | - | I2S in |
| AMP | 15 BCLK | 16 LRC | 7 DIN | - | I2S out |
| MD | 10 | 11 | 12 | 13 | 100R series |

Also on the board: USR LED (47), NET LED (48), BOOT button (0), RST button.

### Different rules from the Maker ESP32
- A1 and A2 are on ADC1, so **Cloud no longer turns the A jacks off**.
- No jack uses a strapping pin, so there is no "unplug A4 to upload" warning.
- A1 and A2 are for analog sensors only. The filter is too slow for DHT and wrong for outputs.
- D1-D3 have two signal pins. The ultrasonic sensor (TRIG pin 3, ECHO pin 4) fits any of them. The light sensor's digital output is on pin 4, not pin 3.
- I2C1 and I2C2 are two buses, so two screens can be used at once.
- There is no stepper, RFID or UART jack.

## The parts

Read from the 19 module projects in `Documents/KiCad/TinkerBit modules/moduels` (signal pins from their RJ11 wiring):

| Kit module | Jack | Signal pins | In Studio today | Work |
|---|---|---|---|---|
| Servo | D | 3 | Yes | New jacks only |
| Buzzer | D | 3 | Yes | New jacks only |
| DHT11 | D | 3 | Yes | New jacks only |
| IR obstacle sensor | D | 3 | Yes | New jacks only |
| Relay | D | 3 | Yes | Check on or off level |
| Ultrasonic | D | 3 TRIG, 4 ECHO | Yes | Fits D1-D3, no longer one special jack |
| Flame sensor | A or D | 3 analog, 4 on/off | On/off only | Pin 4 on a D jack; add the analog reading |
| Light sensor | A or D | 3 analog, 4 on/off | On/off only | Same as flame |
| MQ gas sensor | A | 3 | Yes | The module divides the voltage, so check the threshold |
| Soil moisture | A | 3 | Yes | New circuit, so new dry and wet limits |
| OLED | I2C | 3 SDA, 4 SCL | Yes | New jacks only |
| MPU6050 | I2C | 3 SDA, 4 SCL | Yes | New jacks only |
| Motor driver (DRV8833) | MD | **3 A1, 4 B1, 5 A2, 6 B2** | Same blocks as `l293d` | New pin order, see below |
| Single pixel, LED strip (10) | D | 3 | No | New part and colour blocks |
| LCD 16x2 | I2C | 3 SDA, 4 SCL | No | New part, driver and text blocks |
| IR receiver (TSOP1738) | D | 3, active low | No | New part, "remote button pressed" |
| Speaker amp (MAX98357A) | AMP | 3 BCLK, 4 LRC, 5 DIN | No | New part and "play tone" blocks |
| I2S mic (INMP441) | MIC | 3 SCK, 4 WS, 5 SD | No (today's mic is analog) | Loudness over I2S |

**Motor pins are interleaved.** Motor A is GPIO 10 and 12, motor B is GPIO 11 and 13. The obvious guess (10 and 11, 12 and 13) would drive both motors wrongly.

**In Studio but with no S3 module:** button, knob, LED, 4-channel relay, pump, solenoid, PIR, reed, water, heartbeat, RFID, HC-05, stepper. They stay for the Maker ESP32 and are hidden for the S3. Old-kit modules should not simply be allowed on the S3:
- The I2C jacks idle at about 4.7 V unless the module corrects for it.
- `Button` in the library expects the pin to rest HIGH. The 10k pull-down would make it look pressed all the time.

There is no button, knob or LED module, so Studio offers the board's own **USR LED** and **BOOT button** as built-in parts. Without them the first lessons (LED Blink, Button Lamp) have nothing to use.

## Decisions (defaults unless you say otherwise)

1. **Second board, not a replacement.** The project remembers its board. Projects without one are Maker ESP32.
2. **MicroPython only on the S3.** No Arduino C++ path is added; that path is being removed anyway.
3. **Our own firmware board definition, using the chip's USB Serial/JTAG port.** The stock S3 firmware uses TinyUSB instead. With TinyUSB the board changes USB identity between "running" and "flashing", so Chrome would ask the student to pick the port again, and Studio's safe-mode reset (`ReplLink.hardReset`) would not reset the chip. This is the most important thing to prove first.
4. **Work starts from `micropython-phase4`, merged with `main`,** on a new branch `esp32-s3`. That branch already moved the library to `firmware/micropython/` and holds Edge AI. A trial merge has one conflict, in `ARCHITECTURE.md`. Nothing reaches `main` or students until the S3 passes on hardware.
5. **Only checked modules are offered for the S3.**

## Phases

### Phase 1: Firmware that boots and talks
**Status, 2026-12-23:** the code is written on branch `esp32-s3` and its simulator tests pass for both boards. GitHub builds the firmware for both. On a real board, from Chrome on Windows: install, safe mode 10/10, 100/100 uploads, RST and replugging the cable all pass ([results](../firmware/micropython/RESULTS.md)). USB Serial/JTAG stays, so Phase 3 needs no "pick your board again" step. The steps are in [firmware/micropython/README.md](../firmware/micropython/README.md).

- Board definition `TINKERBIT_S3`: target `esp32s3`, 16 MB flash and partitions, octal PSRAM, `MICROPY_HW_ENABLE_USBDEV` off so the USB Serial/JTAG console is used.
- `build.sh` builds either board. The S3 image is written at `0x0`, not `0x1000`.
- GitHub Actions builds both firmwares on every push to `esp32-s3`, so nobody needs Docker.
- `board.py` becomes one file per board, chosen at build time, so `tinkerbit.info()` reports the right name.
- The library stops assuming the old jacks:
  - `_check` treats `adc2` as "is analog"; split that into `analog` and `adc2`.
  - `DEFAULT`, `WHERE` and the "Move it to D13" messages come from the board file.
  - I2C gets one object per bus instead of one shared `i2c()`.
  - `SAFE_HIGH` is empty on the S3: the motor pins rest LOW, because there is no active-low 4-channel relay.
- `tbsys` and `tbcloud` are compiled for the S3. No GPIO numbers in either.
- **Tests:** simulator tests run once per board.
- **Needs a board:** flash, raw REPL, safe mode, RST, unplug and replug, 100 uploads in a row, all from Chrome on Windows.

**Stop point:** if USB Serial/JTAG is not reliable, fall back to TinyUSB and add a "pick your board again" step to Update board. That changes Phase 3, so it is decided here.

### Phase 2: Studio learns about boards (no visible change)
**Status, 2026-12-23:** done on branch `esp32-s3`. Everything that differs between boards is in [domain/boards](../src/beginner-studio/domain/boards/index.js), one file per board, and the rest of Studio asks the project's board.
- Every existing Studio test passes unchanged. A recording of Studio made before the change (every part on every jack, all built-in projects, saved projects, both themes) matches one made after it, except that a saved project now names its board.
- The S3's board file has everything but its drawing and its firmware file, so no project can use it yet. `boards.test.jsx` checks both boards' pins against the library's `board.py` files.
- On the S3, 24 of the 97 built-in projects have all their parts. Those, and every part on every jack it fits, run on the simulated S3.

What was planned:
- `domain/boards/makerEsp32.js` and `domain/boards/tinkerbitS3.js` hold everything that differs: jacks, pins, conflicts, Cloud locks, allowed parts, preferred jacks, hint texts, firmware file.
- `ports.js` keeps its functions (`portById`, `isPortCompatible`, `pickPortForModule`, `compatibilityHint`, `positionOf`) but reads the active board. About 20 files import from it.
- `board` is added to the saved project in `autosave.js`; missing means Maker ESP32.
- **Done when:** every existing Studio test passes unchanged.

### Phase 3: The S3 in Studio
- **Turning it on:** the S3's board file gets its drawing, its firmware file with the SHA-256, and the USR LED, NET LED and BOOT button as built-in parts. Once it has a drawing, projects can use it.
- **Choosing:** a board picker for new projects and in the top menu. Changing the board of a project with parts asks first, then unplugs what does not fit and lists it.
- **Upload check:** `checkChip` already compares the board with the project (Phase 2). A mismatch should say "This project is for the Maker ESP32, but an S3 is plugged in" and offer to switch.
- **Update board:** connect first, read the chip, then choose the firmware. Each board file has its chip id and flash address (Phase 2), so the wrong image can never be written.
- **Hard reset on Windows:** `replLink.js` and `useSerialMonitor.js` must set DTR again after each RTS, or the S3 never resets. Found on the real board in Phase 1; the test page (`hardReset` in `index.html`) has the fix.
- **After Update board:** restart the S3 with its watchdog (`restartS3` in the test page). With an RTS reset it stays in download mode if BOOT was held. When Connect finds "waiting for download", say so instead of "no board answered".
- **Reconnect:** the S3's USB port disappears for a moment on RST or replug, so Studio picks it up again by itself.
- **Drawing:** a new board layout next to `hub-layout.js`, used by the 2D and 3D views.
- **Templates:** only those whose parts exist on the board are shown (Phase 2), plus new starters using the USR LED and BOOT button.
- **Found in Phase 2, to settle here:**
  - Studio learns the new board when it draws. Code that changes the board and the wiring in one step must call `setActiveBoard` first, or the wiring follows the old board's rules.
  - Studio from before Phase 2 (the live site today) ignores the saved board. It would open an S3 project on the Maker ESP32's jacks, and its next save would drop the board. Keep that in mind before rolling the site back once students have S3 projects.
  - Studio allows one distance sensor per project. The S3 has three jacks for it.

### Phase 4: New parts
In this order, each with library class, blocks, code generation, art and a template:
1. LED strip and single pixel (the `neopixel` driver is already in the firmware)
2. LCD
3. Light sensor, analog reading
4. Speaker (tones first, recorded sounds later)
5. I2S mic (loudness)

6. IR receiver
7. Flame and soil, checked against the new circuits

Drawings for most of these modules already exist in `module-test/components/`.

### Phase 5: Cloud and Edge AI on the S3
- Cloud: same settings and server, no server change expected. NET LED shows connecting and online.
- Edge AI: Motion uses the MPU6050 module, Sensors uses the A and D sensors. Both need fresh examples recorded on the S3.
- Edge AI's "cannot find the motion sensor" help names I2C1. The S3 has two I2C buses, so it must name the jack the sensor is really in.
- Measure memory with Cloud and Edge AI together. The PSRAM should remove today's tightest limit.

### Phase 6: Hardware sign-off, then ship
- Every template on a real S3 board with the real modules.
- Windows, macOS, ChromeOS and Linux.
- Cloud for 24 hours.
- The Maker ESP32 again, to show nothing broke.
- Then merge to `main` and update `ARCHITECTURE.md`, `KIT_DEVICE_SPECS.md` and the Help page.

## Hardware points to check on the bench

1. **3.3 V supply.** The schematic shows only 100nF on the AMS1117 input and output (C3, C1). Your module report says this regulator needs at least 10 uF on the output. Watch 3.3 V while WiFi starts; if the board resets, add 10-22 uF across 3.3 V and GND. On 2026-12-23 one board started WiFi and scanned six times without a restart; a longer Cloud run is still needed.
2. **I2C level.** With a corrected OLED or LCD plugged in, SDA and SCL should idle near 3.2 V. With nothing plugged in they sit well above 3.3 V, limited only by the TVS parts.
3. **Power budget.** Motors, servo, LED strip and speaker all share USB power through one 1N5819 (a 1 A diode).

## Module PCBs that are behind their schematics

In the module folder, 10 PCB files were last saved before their schematic was fixed on 11 December. Ordering boards from them would bring the old faults back:

| Module | Missing on the PCB |
|---|---|
| Buzzer | Q1, R5 |
| DHT | R5 |
| OLED | U2, C3, C4, R5, R6 |
| LCD | U3, Q1, Q2, C3, C4, R5-R8 |
| Speaker amp | R5 |
| I2S mic | C3, C4 |
| Light sensor | R6, R7 (analog still on pin 5) |
| MQ gas | R5, R6 (analog still on pin 4) |
| Ultrasonic | R5, R6 (5 V echo goes to the ESP32) |
| LED strip | LED chain fix (LEDs 6-10 get no data) |

Each needs Update PCB from Schematic (F8), routing and DRC. If boards were already made from newer files kept elsewhere, ignore this list.

## Risks

| Risk | What we do |
|---|---|
| USB Serial/JTAG drops data or loses the port | Proved first, in Phase 1, with a fallback |
| 3.3 V dips look like software bugs | Bench check 1 before any Cloud testing |
| Two boards double the testing | One board file each, and the same tests run for both |
| Module boards still changing | Only checked modules are offered; adding one is a line in the board file |
| Edge AI and Phase 4 code has never run on a real board | It is tested on the S3 and the Maker ESP32 in the same session |

## What I need from you

1. ~~An S3 board on your computer for the Phase 1 test.~~ Done.
2. The main board's PCB file or a straight-down photo, to draw it correctly. **Phase 3 needs this first.**
3. Is a button, knob or LED module coming? If yes, it needs a design that works with the 10k pull-downs.
4. Which module boards were actually made, and from which files.
