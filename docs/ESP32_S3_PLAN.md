# TinkerBit ESP32-S3 board in Beginner Studio: plan

Status: written 2026-12-23. Phases 1 to 3 are done on branch `esp32-s3`; Phases 1 and 3 were checked on a real board. The drawing of the board is provisional (Phase 3). Phases 4 to 6 are not started.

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
- The S3's board file had everything but its drawing and its firmware file, which came in Phase 3. `boards.test.jsx` checks both boards' pins against the library's `board.py` files.
- On the S3, 24 of the 97 built-in projects had all their parts at this point. Those, and every part on every jack it fits, run on the simulated S3.

What was planned:
- `domain/boards/makerEsp32.js` and `domain/boards/tinkerbitS3.js` hold everything that differs: jacks, pins, conflicts, Cloud locks, allowed parts, preferred jacks, hint texts, firmware file.
- `ports.js` keeps its functions (`portById`, `isPortCompatible`, `pickPortForModule`, `compatibilityHint`, `positionOf`) but reads the active board. About 20 files import from it.
- `board` is added to the saved project in `autosave.js`; missing means Maker ESP32.
- **Done when:** every existing Studio test passes unchanged.

### Phase 3: The S3 in Studio
**Status, 2026-12-23:** done on branch `esp32-s3`, and checked from Studio on the real board. One thing is provisional: **where the jacks, buttons and lights sit on the drawing is a guess**, because there is no PCB file or photo of the board yet. Every position is in [module-test/components/s3-layout.js](../module-test/components/s3-layout.js). Correct that file, then run `node module-test/tools/export-studio-art.mjs`.

What students get:
- **Choosing a board:** a board button on the Build page (top left) and "Change board" in the account menu. A new project starts on the board used last. Switching a project with parts asks first and lists the parts the other board has no place for. Undo brings everything back.
- **Wrong board:** Studio sees which board is plugged in when it connects (the S3 has its own USB id), says so, and offers to switch the project. An upload to the wrong board is refused before anything is written.
- **Update board** picks the firmware by the chip that answers, then restarts the S3 with its watchdog, so it never stays in install mode.
- **RST and a pulled cable:** Studio finds the board again by itself, and Board messages go on after RST.
- **USR LED and BOOT button** are the LED and Push Button of the S3. With them 49 of the 97 built-in projects have all their parts. LED Blink and Button Lamp were already the first two starters, so no new ones were needed.
- **Up to three distance sensors,** one in each D jack.

How it was checked:
- **Real S3, Chrome on Windows:** wrong-board note and refusal, switching, upload (2.5 s), messages from the first line, messages after a restart, reconnecting after 5 s off USB, Update board (18 s). LED Blink and Button Lamp were checked at the pins (GPIO 47 and GPIO 0). The restart and the 5 s were done by the chip itself; the RST button and the cable were tried by hand in Phase 1.
- **Maker ESP32:** a recording of 3,946 results (every part on every jack, all projects, saved projects, both themes) matches the one from Phase 2, apart from the new board button. It was not tried on a real Maker ESP32.
- **Every S3 project** runs on the simulated S3, also with two distance sensors.

Found on the real board: a program that prints without a pause (Button Lamp does) froze the page, because the S3's USB is much faster than the Maker ESP32's 115200 baud. Board messages are now drawn at most ten times a second.

Not checked yet: picking the S3 in Chrome's own list, macOS and ChromeOS, and the jacks with real modules (Phase 6).

Notes for later:
- Studio learns the new board when it draws. Code that changes the board and the wiring in one step must call `setActiveBoard` first (`onBoard` in `useStudioActions.js` does), or the wiring follows the old board's rules.
- Studio from before Phase 2 (the live site today) ignores the saved board. It would open an S3 project on the Maker ESP32's jacks, and its next save would drop the board. Keep that in mind before rolling the site back once students have S3 projects.
- The NET LED is not a part. It is kept for the Cloud status in Phase 5.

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
- The drawing corrected from the PCB file or a photo.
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

The schematics were fixed on 11 December. There are two sets of PCB files on this computer, and neither has every fix. Only parts and connections were compared; no DRC was run.

- **Documents** (`Documents/KiCad/TinkerBit modules/moduels`): 10 PCB files are older than the fixes. These are the ten modules below.
- **Downloads** (`Downloads/moduels-jlc/moduels`, 11 and 12 December): newer, with most of the fixes.

| Module | In the newer files (Downloads) |
|---|---|
| Speaker amp, I2S mic, light sensor, ultrasonic, LED strip | Fixed |
| Buzzer | **Half fixed:** it has the transistor, but not its 1k base resistor (R5). With only the main board's 100R the pin has to give about 26 mA |
| DHT | Not fixed: R5 (10k pull-up) is missing, so the data line rests near 2.35 V, too low to read reliably |
| MQ gas | Not fixed: the gas level is on pin 4, which the A jacks do not read, and there is no divider (R5, R6) for its 4.7 V |
| OLED | Not fixed: U2, C3, C4, R5, R6 (3.3 V supply, I2C level) are missing |
| LCD | Not fixed: U3, Q1, Q2, C3, C4, R5-R8 (3.3 V supply, level shifter) are missing |

The last five need Update PCB from Schematic (F8), routing and DRC before boards are ordered.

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
2. The main board's PCB file or a straight-down photo, to correct the drawing. **Needed before students get the S3.**
3. Is a button, knob or LED module coming? If yes, it needs a design that works with the 10k pull-downs.
4. Which module boards were actually made, and from which files.
