# TinkerBit ESP32-S3 board in Beginner Studio: plan

Status: written 2026-12-23. Phases 1 to 3 are done on branch `esp32-s3`, and Phases 1 and 3 were checked on a real board. The drawing follows a 3D picture of the board. Phases 4 to 6 are not started.

**Changed on 2026-12-23: this is the only board.** The plan was a second board next to the Maker ESP32. After Phase 3 the older board was removed from Studio (see "The older board is removed" below), so everything about choosing between boards is history.

Goal: a student with the new ESP32-S3 board wires parts, presses Upload and it works, including Cloud and Edge AI. A project made for the Maker ESP32 is moved to this board when it opens.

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

Also on the board: USR LED (47), NET LED (48), BOOT button (0), RESET button.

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

**In Studio but with no module checked on the S3:** knob, 4-channel relay, pump, solenoid, PIR, reed, water, heartbeat, RFID, HC-05, stepper. They are hidden. Old-kit modules should not simply be allowed on this board:
- The I2C jacks idle at about 4.7 V unless the module corrects for it.

**LED and push button:** both are modules in the kit, for D1, D2 or D3 (since 2026-12-24). A student without them can use the board's own **USR light** and **BOOT button**. The LED module blinks on the real board (2026-12-24). The button module only connects pin 3 to GND when pressed and has no pull-up (measured on the real board, 2026-12-24), so it puts no voltage on the pin. It works in Button Lamp on the real board since the fix below.

**Knob:** not in Studio yet. The jack gives the 10K knob module about 4.7 V, and the module very likely passes more than 3.3 V on to the signal pin. It needs 5.1k between VCC and the pot first.

What works for a button module with the 10k pull-downs on D1–D3:

| Module | At rest | Pressed | Result |
|---|---|---|---|
| Pulls its wire up when pressed | LOW | HIGH | Works, if the wire gets 3.3 V at most |
| Connects its wire to GND, with a 4.7k pull-up to VCC | about 3.2 V | LOW | Works |
| The same with a 10k pull-up | about 2.4 V | LOW | Not reliable: the chip promises HIGH only above 2.5 V |
| Connects its wire to GND, no pull-up (**the kit's module**) | LOW | LOW, but firmly | Works, with the trick below |

`Button` in the library takes the state while the program starts as "not pressed", so it reads all the working sorts.

**The trick for a button to GND:** the level alone cannot show the press, because the wire reads LOW anyway. When it reads LOW, the library sets it HIGH for about 0.2 µs, lets go and looks at once. A loose wire stays HIGH for about 0.5 µs, because the 10k needs that long to pull it down. A pressed button pulls it LOW straight away. The 100 Ω in the wire keeps the current to about 25 mA for that moment. BOOT has no such resistor, so it is never driven.

## Decisions (defaults unless you say otherwise)

1. ~~Second board, not a replacement.~~ **The only board** since 2026-12-23. The project still remembers its board, so that a project of the older one is recognised and moved.
2. **MicroPython only.** There is no Arduino C++ path.
3. **Our own firmware board definition, using the chip's USB Serial/JTAG port.** The stock S3 firmware uses TinyUSB instead. With TinyUSB the board changes USB identity between "running" and "flashing", so Chrome would ask the student to pick the port again, and Studio's safe-mode reset (`ReplLink.hardReset`) would not reset the chip. This is the most important thing to prove first.
4. **Work starts from `micropython-phase4`, merged with `main`,** on a new branch `esp32-s3`. That branch already moved the library to `firmware/micropython/` and holds Edge AI. A trial merge has one conflict, in `ARCHITECTURE.md`. Nothing reaches `main` or students until the S3 passes on hardware.
5. **Only checked modules are offered for the S3.**

## Phases

### Phase 1: Firmware that boots and talks
**Status, 2026-12-23:** the code is written on branch `esp32-s3` and its simulator tests pass. GitHub builds the firmware. On a real board, from Chrome on Windows: install, safe mode 10/10, 100/100 uploads, RESET and replugging the cable all pass ([results](../firmware/micropython/RESULTS.md)). USB Serial/JTAG stays, so Phase 3 needs no "pick your board again" step. The steps are in [firmware/micropython/README.md](../firmware/micropython/README.md).

- Board definition `TINKERBIT_S3`: target `esp32s3`, 16 MB flash and partitions, octal PSRAM, `MICROPY_HW_ENABLE_USBDEV` off so the USB Serial/JTAG console is used.
- `build.sh` builds it. The image is written at `0x0`, not `0x1000`.
- GitHub Actions builds the firmware on every push to `esp32-s3`, so nobody needs Docker.
- `board.py` holds everything about the board, so `tinkerbit.info()` reports the right name.
- The library stops assuming the old jacks:
  - `_check` treats `adc2` as "is analog"; split that into `analog` and `adc2`.
  - `DEFAULT`, `WHERE` and the "Move it to D13" messages come from the board file.
  - I2C gets one object per bus instead of one shared `i2c()`.
  - `SAFE_HIGH` is empty on the S3: the motor pins rest LOW, because there is no active-low 4-channel relay.
- `tbsys` and `tbcloud` are compiled for the S3. No GPIO numbers in either.
- **Needs a board:** flash, raw REPL, safe mode, RESET, unplug and replug, 100 uploads in a row, all from Chrome on Windows.

**Stop point:** if USB Serial/JTAG is not reliable, fall back to TinyUSB and add a "pick your board again" step to Update board. That changes Phase 3, so it is decided here.

### Phase 2: Studio stops assuming the older board (no visible change)
**Status, 2026-12-23:** done on branch `esp32-s3`. Everything about a board moved into one place, and the rest of Studio asks it instead of naming jacks. A recording of Studio made before the change (every part on every jack, all built-in projects, saved projects, both themes) matched one made after it. That place is now [domain/board.js](../src/beginner-studio/domain/board.js), and `board.test.jsx` checks its pins against the library's `board.py`.

### Phase 3: The S3 in Studio
**Status, 2026-12-23:** done on branch `esp32-s3`, and checked from Studio on the real board. Where the jacks, buttons and lights sit on the drawing was a guess at first. Since 2026-12-24 it follows a 3D picture of the board, to about 0.3 mm. Every position is in [module-test/components/s3-layout.js](../module-test/components/s3-layout.js). After changing one, run `node module-test/tools/export-studio-art.mjs`.

What students get:
- **Another board is refused**, when it is picked (the S3 has its own USB id) or before anything is written to it.
- **Update board** restarts the S3 with its watchdog, so it never stays in install mode.
- **RESET and a pulled cable:** Studio finds the board again by itself, and Board messages go on after RESET.
- **49 of the 97 built-in projects** have all their parts. Since 2026-12-24 the LED and the Push Button are drawn as modules on a cable in D1–D3, like every other part. Without the modules, a student can pick the USR light and the BOOT button.
- **Up to three distance sensors,** one in each D jack.

How it was checked:
- **Real S3, Chrome on Windows:** upload (2.5 s), messages from the first line, messages after a restart, reconnecting after 5 s off USB, Update board (18 s). LED Blink and Button Lamp were checked at the pins (GPIO 47 and GPIO 0). The restart and the 5 s were done by the chip itself; the RESET button and the cable were tried by hand in Phase 1.
- **Every project** runs on the simulated S3, also with two distance sensors.

Found on the real board: a program that prints without a pause (Button Lamp does) froze the page, because the S3's USB is much faster than the Maker ESP32's 115200 baud. Board messages are now drawn at most ten times a second.

Not checked yet: picking the S3 in Chrome's own list, macOS and ChromeOS, and the jacks with real modules (Phase 6).

Notes for later:
- The live site today is Studio from before Phase 2. It ignores the saved board: it would open a project of this board on the Maker ESP32's jacks, and its next save would drop the board. Keep that in mind before rolling the site back once students have projects for this board.
- The NET LED is not a part. It is kept for the Cloud status in Phase 5.

### The older board is removed
**Status, 2026-12-23:** done on branch `esp32-s3`.
- Studio, the library, the simulator, the test page, the board drawing and the firmware build are for this board only. The Arduino code of Beginner went first, because only the older board could use it.
- **Projects saved for the older board** are moved when they open: a part stays in a jack of the same name when it fits there, the others go where they fit, and parts with no place are taken out with their blocks. Studio names those parts. The project as it was stays in the browser under `tb_beginner_project_old:<account>`; there is no button to open it. All 97 built-in projects of the older board were opened this way: 49 keep every part, and none came out broken.
- **48 of the 97 built-in projects are hidden, not deleted.** They come back when their parts are added to `parts` in `board.js`.
- The locked Advanced mode keeps its Maker ESP32.
- Once this is on the live site, a class that still has the older board cannot use Studio. The last version for it is commit `1a34a112`.

### Phase 4: New parts
The next firmware build has library 0.4.0 in it (button modules on D1–D3). Once its `.bin` is in Studio, take `_tb_button_on_d` out of [boot.py](../firmware/micropython/boot.py): it does the same for boards that have library 0.3.0. [tbbutton.py](../firmware/micropython/tbbutton.py) stays a file until the library itself keeps quick presses.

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
- Cloud: same settings and server, no server change needed. **A real S3 connects since 24 December 2026.** It needed one fix: the board's clock says the year 2000 after a power cut, so it refused the server's certificate. `firmware/micropython/tbclock.py` sets it. NET LED shows connecting and online.
- Edge AI: Motion uses the MPU6050 module, Sensors uses the A and D sensors. Both need fresh examples recorded on the S3.
- Edge AI's "cannot find the motion sensor" help names I2C1. The S3 has two I2C buses, so it must name the jack the sensor is really in.
- Measure memory with Cloud and Edge AI together. The PSRAM should remove today's tightest limit.

### Phase 6: Hardware sign-off, then ship
- ~~The drawing corrected from the PCB file or a photo.~~ Done, from a 3D picture.
- Every template on a real S3 board with the real modules.
- Windows, macOS, ChromeOS and Linux.
- Cloud for 24 hours.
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
| Module boards still changing | Only checked modules are offered; adding one is a line in the board file |
| Edge AI and Phase 4 code has never run on a real board | It is tested on the S3 in Phase 5 |

## What I need from you

1. ~~An S3 board on your computer for the Phase 1 test.~~ Done.
2. ~~The main board's PCB file or a straight-down photo, to correct the drawing.~~ Done, from a 3D picture.
3. The KiCad files of the 10K knob module, to add its resistor ("Knob" above). ~~The button module's schematic~~: measured on the board instead.
4. Which module boards were actually made, and from which files.
