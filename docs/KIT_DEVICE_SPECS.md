# TinkerBit ESP32-S3 kit: device specs

The parts Beginner Studio supports, the jack each one plugs into, what it reads or does, and the limits the Studio enforces. The source of truth is [board.js](../src/beginner-studio/domain/board.js) (jacks, and which parts work with the board), [modules.js](../src/beginner-studio/domain/modules.js) (parts) and [pycodegen.js](../src/beginner-studio/domain/pycodegen.js) (what the generated program does).

**Totals: 17 parts, 9 inputs and 8 outputs.** Two are in the chip (Bluetooth and TinkerBit Cloud). The board also has a light (USR) and a button (BOOT) of its own, for a student without those modules.

---

## 1. Board and jacks

Board: TinkerBit ESP32-S3 (ESP32-S3-WROOM-1 N16R8: 16 MB flash, 8 MB PSRAM), USB-C straight to the chip. On every jack pin 1 is VCC (about 4.7 V) and pin 2 is GND.

| Jack | GPIO (from pin 3) | Kind | Used by |
|------|------|------|---------|
| I2C1 | IO8 SDA, IO9 SCL | I2C | OLED screen, MPU6050 |
| I2C2 | IO41 SDA, IO42 SCL | I2C, a bus of its own | Same as I2C1 |
| D1 | IO17, IO18 | Digital, two wires | On/off parts, servo, DHT11, distance sensor |
| D2 | IO14, IO21 | Digital, two wires | Same as D1 |
| D3 | IO39, IO40 | Digital, two wires | Same as D1 |
| A1 | IO1 | Analog | Soil moisture, gas |
| A2 | IO2 | Analog | Same as A1 |
| MIC | IO4 SCK, IO5 WS, IO6 SD | I2S in | Nothing yet (I2S microphone) |
| AMP | IO15 BCLK, IO16 LRC, IO7 DIN | I2S out | Nothing yet (speaker) |
| MD | IO10 A1, IO11 B1, IO12 A2, IO13 B2 | Motor | Motor driver |
| On the board | IO47 USR light, IO48 NET light, IO0 BOOT button | — | USR can be the LED and BOOT the push button, without a module. NET is kept for the Cloud state |
| ESP (in the chip) | — | Radio | Bluetooth (BLE), TinkerBit Cloud |

Jack rules:

- **A1 and A2 are for analog sensors only**: their 1k + 100nF filter is too slow for anything else. They keep working while Cloud is on.
- **D1–D3 have 10k pull-downs**: the kit's button only connects its wire to GND, which reads LOW anyway. The library sees the press with a trick, see "LED and push button" in [ESP32_S3_PLAN.md](ESP32_S3_PLAN.md).
- **I2C1 and I2C2 are two buses** at 100 kHz: the OLED and the MPU6050 can use one each.
- No jack shares a wire with another, and none is a strapping pin.

### 1.1 More than one of the same part

Parts for D1–D3, A1 and A2 can be plugged in more than once, as long as there is a jack: button, LED, relay, buzzer, servo, soil moisture, MQ-2, DHT11, distance sensor, IR obstacle, light and flame sensor. Every other part stays one per board.

- The second copy is called "Relay Module 2" on the board, in the palette and in Board messages. The first copy shows as "Relay Module 1" while there are two.
- Each copy has its own reading: `obstacleNear` and `obstacleNear2`, `temperature`/`humidity` and `temperature2`/`humidity2`.
- Each copy gets its own If option, Cloud reading and Edge AI input. A part block (turn relay on, set servo angle, ...) has a "Which part" dropdown to point it at the other copy.
- Copy numbers never change: unplugging Relay Module 1 leaves Relay Module 2 and its blocks as they were, and the next relay plugged in takes number 1 again.

---

## 2. Input devices (9)

| Part | Jack | Reading (variable) | Range / unit | Notes |
|------|------|--------------------|--------------|-------|
| Push Button | D1–D3, or BOOT on the board | Pressed or not (`buttonState`) | Yes / no | Do not hold it while the program starts: that state counts as not pressed. With BOOT held, the board waits for an install |
| MQ-2 Gas Sensor | A1, A2 | Gas level (`gasLevel`) | 0–4095 (raw) | Average of 16 readings. Heater needs about a minute. Not ppm |
| Capacitive Soil Moisture | A1, A2 | Soil moisture (`soilMoisture`) | 0–100 % | Raw ≈3200 in air = 0 %, ≈1200 in water = 100 %, measured on the older module. The new one still has to be measured |
| DHT11 Temp & Humid | D1–D3 | Temperature (`temperature`), humidity (`humidity`) | °C, % | Read at most every 2 s |
| HC-SR04 Ultrasonic | D1–D3 | Distance (`distance`) | 2–400 cm; −1 = no echo | Trig on pin 3, Echo on pin 4. **Boards made from the files before 11 December send 5 V into the chip** |
| IR Obstacle Sensor | D1–D3 | Something in front (`obstacleNear`) | Yes / no | Active-low; screw sets the distance |
| LDR Light Sensor | D1–D3 | Dark or not (`isDark`) | Yes / no | On pin 4. Screw sets how dark |
| Flame Sensor | D1–D3 | Flame seen (`flameSeen`) | Yes / no | On pin 4. Active-low |
| MPU6050 Motion | I2C1, I2C2 | Tilt (`tiltAngle`), shake (`shakeLevel`) | −90 to 90°; 0–100 (−1 = sensor missing) | Address 0x68 or 0x69, retried every 5 s. Edge AI learns moves from it |

Yes / no sensors are used as "If ... sees something" blocks; number sensors are compared with <, >, ≤, ≥, = or ≠.

---

## 3. Output devices (8)

| Part | Jack | Blocks | Limits | Notes |
|------|------|--------|--------|-------|
| LED | D1–D3, or USR on the board | On / off, brightness, blink, fade | Brightness 0–255; blink 20–60000 ms; fade 200–60000 ms | Brightness is PWM on the same pin; a fade is a loop over it |
| Relay Module | D1–D3 | On / off | — | Switches a bigger gadget |
| Buzzer | D1–D3 | Beep, on / off | Beep 20–10000 ms | Kept off while the board starts |
| Servo Motor | D1–D3 | Set angle | 0–180° | 500–2400 µs pulses |
| Motor Driver (DRV8833) | MD | Set speed (motor A or B, forward or backward), stop | Speed 0–255 | Motor A = IO10/IO12, motor B = IO11/IO13 |
| OLED Screen | I2C1, I2C2 | Show text, show number | 128 × 64 pixels | SSD1306 at address 0x3C |
| Bluetooth (BLE) | In the chip | Turn on with a name, send text | — | Cannot be used with Cloud |
| TinkerBit Cloud | In the chip (WiFi) | Readings (automatic, at most every 5 s), alerts, "send now" | Up to 4 switches and 2 sliders from the phone dashboard | Cannot be used with BLE; 2.4 GHz WiFi only |

None of these modules has been tried on a real board yet, apart from the two parts on the board itself. Which module PCBs still need fixing is in [ESP32_S3_PLAN.md](ESP32_S3_PLAN.md).

### 3.1 Not offered

Potentiometer, analog microphone, heartbeat, PIR, reed switch, water level, pump, solenoid lock, 4-channel relay, stepper, RFID and HC-05 belong to the older kit (Maker ESP32). They have no jack on this board, or no module that was checked with it. The new LED module and 10K knob module have not been checked with it yet either. An older I2C module would put 4.7 V on the chip's pins.

---

## 4. Program blocks that need no part

| Block | Limits |
|-------|--------|
| Wait | 0–3600 s |
| Repeat | 0–1000 times |
| If … then / otherwise | Compares any reading above, a Cloud switch or slider, or the Edge AI answer |
| Print text, print variable | To Board messages (over USB) |

## 5. Edge AI (uses the parts above)

| Kind | Learns from | Example |
|------|-------------|---------|
| Motion | MPU6050 (6 axes, 100 readings a second, 24 features per move) | Wave, circle, knock |
| Sensors | The number and yes / no sensors wired in (not the button) | Empty room, someone here |

Limits: 2–4 things, 10–40 examples each, names up to 16 letters. The model runs on the board; no internet needed.
