# TinkerBit — project documentation

**Product:** browser studio for the TinkerBit ESP32-S3 RJ11 kit  
**Modes:** Beginner (`/beginner`) and Advanced (`/ide`). **Advanced is locked** while we focus on Beginner (see "Advanced mode lock" in section 4.1).  
**Audience:** students, teachers, and anyone who needs to see how the app is put together

This is the project document. It is written as five parts:

1. What TinkerBit is and what it includes  
2. How a person uses Beginner and Advanced  
3. The physical kit: modules, jacks, and the rules the software enforces  
4. How the software is built: pages, login, codegen, MicroPython upload, compile, and flash  
5. What can go wrong, how the app handles it, and where the code lives  

---

## 1. Product overview and features

TinkerBit is a web application for a physical electronics kit. The board is the **TinkerBit ESP32-S3**, with RJ11 jacks. Students plug sensors and actuators into those jacks, then program the board in a browser. They do not install anything, and they do not type code unless they want to read the MicroPython the app generated.

Beginner Studio is for this one board. The board before it, the Maker ESP32, is left only in the locked Advanced mode (section 3.4).

The same kit is used in two products:

| Mode | URL | Who it is for | How you program |
|------|-----|---------------|-----------------|
| **Beginner Studio** | `/beginner` | First lessons, classrooms, kit tours | Pick a module, plug it into a jack, click action blocks. Live MicroPython appears on the side. |
| **Advanced IDE** (locked) | `/ide` | Students who already know blocks | OpenBlock Blockly for the older Maker ESP32. Generic pin blocks, kit device blocks, motors, I2C, and Blynk. Paused for now: `/ide` redirects to Beginner. |

The two modes reach the board in different ways, both from the browser over USB (Web Serial):

- **Beginner** sends a MicroPython program straight to the board, with no compile step and no server in between, so it keeps working offline once the page has loaded. The board runs the **TinkerBit firmware**: MicroPython with the kit library built in, installed once per board with **Update board** (section 4.8).
- **Advanced** compiles an Arduino sketch on a server and flashes it (section 4.5).

Chrome or Edge on a computer is required. A phone or Firefox cannot open the USB port.

There is no student project database in this repository. Work lives in the browser session. Beginner templates load a ready-made wiring and program. Advanced projects use the IDE’s own save path.

### 1.1 What the product includes

**Accounts**

- Google sign-in before Choose, Beginner, or Advanced.  
- A **Choose** page: Beginner or Advanced. While Advanced is locked it shows as "Paused for now", not as a link.  
- Localhost can open Choose without a session so developers can work offline.

**Beginner Studio**

- A drawing of the board with its jacks (I2C1, I2C2, D1–D3, A1, A2, MIC, AMP, MD) and the parts on the board itself (USR light, BOOT button, ESP). The drawing follows a 3D picture of the real board, to about 0.3 mm.  
- A shelf of kit modules. Click a module, then click a jack that accepts it. Illegal jacks stay blocked and show a short hint.  
- SVG cables from jack to module card. Cards can be dragged; the cable midpoint can bend. Moving a card does not change the GPIO in the sketch.  
- A project library and a quick-start strip. Opening a project lands on **Build**, not Code, so the student sees the wiring first.  
- A Code view: wait, repeat, if/else, print text, print a variable, plus one action per wired module (LED on/off/blink/brightness/fade, read soil, print climate, and so on).  
- A live code panel ("Your program as MicroPython") that updates whenever wiring or blocks change. That text is what the gold button sends, as `main.py`.  
- One gold button, **Put it on my board**: it lists what to plug in when the cables changed, lets the student choose the board, gets a new board ready and sends the program. Plus a serial monitor. **Start** restarts the board so the program's first lines show. Studio finds the board again by itself after RESET or a pulled cable.  
- **Update board** in the account menu: shows what the board runs and installs the TinkerBit firmware.  
- A status bar that prints the jack map so a teacher can check a cable without opening this document.

**Advanced IDE**

- The OpenBlock / Scratch-style workspace: toolbox, canvas, hardware header, serial console.  
- Maker ESP32 categories that were already there: digital write/read, analog read, L293D motors, stepper, I2C begin, Blynk.  
- Maker Kit categories for the older kit: sensors, outputs, radio (onboard BLE and HC-05), including IR, PIR, reed, LDR, flame, water level, MPU6050, buzzer tones, LED brightness, pump and door lock.  
- Compiles on the server and flashes over USB.

**Upload and hardware**

- Beginner (MicroPython): no compile. Upload writes `main.py` (plus the library files or Cloud settings when needed) through the MicroPython raw REPL, then restarts the program. It takes 2–3 s.  
- Update board: writes the TinkerBit firmware with esptool, in about 18 s.  
- Any other board is refused, before anything is written to it.  
- Advanced: compile on a server (`arduino-cli`). The browser only receives firmware and writes it over USB.  
- ESP32 download mode (Update board and Advanced): classic auto-reset, slower laptop timing, USB-JTAG reset, then “hold BOOT”. A board with its own USB in Beginner gets one automatic try, then BOOT and RESET by hand.  
- Arduino Uno support stays in the code for old Advanced projects; Advanced's board list shows only the Maker ESP32.  
- Advanced kit sketches print at 9600, Blynk sketches at 115200. The serial console must match.

### 1.2 What the product does not do

- It does not replace the Arduino IDE for arbitrary sketches you type yourself (Advanced can, but the compile server only allows three board types).  
- It does not store class rosters or cloud projects in this repo.  
- It does not run on Safari, Firefox, or a phone for upload.  
- It does not ship Arduino sensor libraries to the browser. For Advanced sketches, the Servo, OLED, RFID, and pulse libraries must already be on the compile server. MicroPython drivers are part of the TinkerBit firmware.  

---

## 2. User point of view

This section is the path a student or teacher actually takes.

### 2.1 First visit

1. Open the site.  
2. Sign in with Google.  
3. On **How do you want to code?**, pick **Beginner** or **Advanced**.

Beginner is the kit lesson: wire, click blocks, read the MicroPython, upload. Advanced is the full block IDE: more control, Blynk, and generic pins.

### 2.2 Beginner — a typical lesson

**Build is the home screen.** After you pick a template, you still land on Build.

**Wire**

1. Click a module in the shelf, for example **Servo Motor**.  
2. Legal jacks highlight. For a servo these are **D1**, **D2** and **D3**. A1 does not work: the A jacks are for analog sensors only.  
3. Click the jack. A card and a cable appear.  
4. Add the rest of the lesson the same way:

   - LED, push button, servo, buzzer, relay, DHT11, HC-SR04, IR, light and flame sensors → **D1**, **D2** or **D3**.  
   - Soil moisture and MQ-2 → **A1** or **A2**.  
   - Motor driver → **MD**.  
   - OLED and MPU6050 → **I2C1** or **I2C2**.  
   - No LED or button module? Click **USR** (the light) or **BOOT** (the button) on the board instead. They need no cable.  
   - Bluetooth and Cloud → no cable. They are in the chip (**ESP**).  
   - **MIC** and **AMP** wait for their parts ([ESP32_S3_PLAN.md](docs/ESP32_S3_PLAN.md), Phase 4).

5. If a jack is wrong, the app shows a short reason instead of connecting.

**Program**

6. Open **Code**. The palette lists control blocks and the actions of whatever you wired.  
7. Click **On / Off**, **Brightness**, **Blink**, **Read distance**, **Print soil moisture**, and so on.  
8. LED brightness is 0–255 PWM on the same pin as On/Off.  
9. Use **If…then** to compare a sensor (soil below 40, distance under 20 cm, button pressed).  
10. Watch the code panel (MicroPython). You do not edit it for a normal lesson.

**Upload and see output**

11. Use **Chrome or Edge** on a computer. Use a data USB cable.  
12. Close Arduino IDE Serial Monitor, Thonny, PuTTY, or another TinkerBit tab. Only one program can own the COM port.  
13. Click **Put it on my board**, plug in what the list says and click **All plugged in**. If Chrome shows a list, choose "USB JTAG/serial debug unit". Chrome remembers the board, so this is once per computer.  
14. The first time a board is used here, Studio offers **Get my board ready**. It installs the TinkerBit firmware, once per board, and then sends the program. **Update board** in the account menu does the same by hand.  
15. Studio checks the board, stops the last program, installs the library files if they changed, writes your program as `main.py` and starts it. It usually takes a few seconds and uses no server.  
16. Start the serial monitor. Start restarts the board, so you see `TinkerBit Beginner ready` and then a line for each action (`LED: ON`, `HC-SR04 cm=42`, `Soil moisture=61 %`).

**If Studio says the board is not ready**

- "Your board is new to Studio" or "Your board needs an update first": click **Get my board ready**.  
- "This is another board. Studio works only with the TinkerBit ESP32-S3.": plug in the TinkerBit board.  
- "Newer TinkerBit firmware than this page": reload the page.  
- A program that never gives control back is handled by Studio itself: it restarts the board in safe mode, which skips `main.py`.

**If Update board does not start**

- Hold **BOOT** on the board, press **RESET** once, then let go of BOOT. Studio goes on by itself.  
- Still stuck: try another USB port or cable.

**If the serial window is empty**

- After an upload, press Start again. Start restarts the board; if nothing appears within 4 s, press RESET once.  
- If BOOT was held while the board started, it waits for an install and runs nothing. Press RESET on its own.

**If a project was made for the older board**

Studio moves it to this board when it opens. A part stays in a jack of the same name when it fits there; the others move to one that takes them. Parts with no place on this board are taken out with their blocks, and Studio names them. The old project stays in the browser as it was saved (section 4.3).

### 2.3 Advanced — a typical session

> **Locked for now.** `/ide` and the IDE example pages redirect to `/beginner` until Advanced mode is switched back on (section 4.1). The steps below describe it when it is open.

1. Open `/ide`. It starts on the Maker ESP32 (the older board), the only board in the board list. The TinkerBit ESP32-S3 is not in Advanced. Other OpenBlock boards stay in the code (hidden by `KIT_DEVICE_ID` in [devices/index.jsx](src/lib/libraries/devices/index.jsx)), so old projects saved for them still open.  
2. Drag blocks from **Maker Kit Sensors**, **Maker Kit Outputs**, or **Maker Kit Radio**, or from Digital / Analog / Motors / Stepper / I2C / Blynk.  
3. On kit blocks, pick the jack (D13, A1, …). A4 is shown as **A4 (BOOT)**. D5 is not in any jack list: only the HC-SR04 block uses it. Old projects saved with D4 or D5 fall back to D13 and the sketch says so in a comment.  
4. Connect and Upload. Advanced always compiles an Arduino sketch.  
5. Open the hardware console at 9600 for kit sketches.

### 2.4 Classroom checklist

- Browser: Chrome or Edge, desktop, HTTPS or localhost.  
- Driver: none on Windows 10 and later. The board has its own USB, with no CH340 or CP210x chip.  
- One serial owner: close the Arduino IDE monitor (or Thonny) before Connect.  
- Firmware: run **Update board** once per board before the first lesson.  
- Cable: data cable, not charge-only.  
- Jacks: follow the table in section 3. Studio does not let a part go into a wrong jack on the screen, but it cannot see where the real cable is plugged in.  

---

## 3. Kit catalog, jacks, and software rules

Beginner only offers modules that work with the board. Everything about the board is in one file, [board.js](src/beginner-studio/domain/board.js); the library on the board has the same pins in [board.py](firmware/micropython/lib/tinkerbit/board.py), and a test checks that they agree.

### 3.1 Jack map

Pin 1 of every jack is VCC (about 4.7 V) and pin 2 is GND.

| Jack | GPIOs (from pin 3) | What it is for |
|------|-------|----------------|
| I2C1 | SDA 8, SCL 9 | OLED, MPU6050 |
| I2C2 | SDA 41, SCL 42 | The same, on a bus of its own |
| D1 | 17, 18 | On/off parts, servo, DHT11, distance sensor (Trig, Echo). 10k pull-downs |
| D2 | 14, 21 | Same as D1 |
| D3 | 39, 40 | Same as D1 |
| A1 | 1 | Analog sensors only (1k + 100nF filter) |
| A2 | 2 | Same as A1 |
| MIC | 4 SCK, 5 WS, 6 SD | I2S microphone (not in Studio yet) |
| AMP | 15 BCLK, 16 LRC, 7 DIN | I2S speaker (not in Studio yet) |
| MD | 10, 11, 12, 13 | Motor driver. Motor A is 10 and 12, motor B is 11 and 13 |

On the board itself: USR light (47), NET light (48, kept for the Cloud state), BOOT button (0), RESET button, and Bluetooth and WiFi in the chip (ESP).

### 3.2 Modules and what the student can do

| Module | Jack | Actions in Beginner |
|--------|--------------|---------------------|
| Push button | D1–D3, or BOOT on the board | Is pressed? |
| LED | D1–D3, or USR on the board | On/Off, Brightness 0–255 PWM, Blink, Fade |
| Relay (1 ch) | D1–D3 | On/Off |
| Buzzer | D1–D3 | Beep, On/Off |
| Servo | D1–D3 | Set angle |
| Motor driver | MD | Motor A/B speed and direction, stop |
| OLED | I2C1, I2C2 | Show text, show number |
| MQ-2 | A1, A2 | Read / print raw gas (heater needs ~1 min; not ppm) |
| Capacitive soil | A1, A2 | Moisture 0–100% |
| DHT11 | D1–D3 | Temp, humidity, print climate (sample every 2 s) |
| HC-SR04 | D1–D3 | Distance cm (invalid echo → −1) |
| IR obstacle, light, flame | D1–D3 | Yes / no |
| MPU6050 motion | I2C1, I2C2 | Tilt in degrees and shake 0–100; the sensor Edge AI learns moves from |
| BLE (onboard) | ESP | Advertise name, send text |
| TinkerBit Cloud (onboard) | ESP | Readings, dashboard switches and sliders, alerts (section 4.6) |

Control blocks (no jack): Wait, Repeat, If…then, Print text, Print variable.

Twelve parts of the older kit are still in the catalog ([modules.js](src/beginner-studio/domain/modules.js)) but not offered, because they have no jack on this board or no module that was checked with it: potentiometer, analog microphone, heartbeat, PIR, reed switch, water level, pump, solenoid lock, 4-channel relay, stepper, RFID and HC-05. The ready-made projects that need them are hidden too: 49 of 97 are shown. Adding a part to `parts` in `board.js` brings both back.

### 3.3 Rules the software enforces

These are the reasons a jack stays grey.

| Rule | Why it exists | What the app does |
|------|---------------|-------------------|
| A1 and A2 take analog sensors only | Their filter is too slow for the DHT11, a servo or an echo | Other parts go to D1–D3; the hint says so. |
| USR and BOOT take one part each | They are the board's own light and button | Only the LED goes on USR and only the button on BOOT, without a cable. Studio uses them by itself only when D1–D3 are full. |
| A button on D1–D3 is not read like BOOT | The 10k pull-down wins against the chip's own pull-up, so the kit's button (to GND) reads LOW either way | The library sets the wire HIGH for about 0.2 µs and looks right after: only a pressed button pulls it LOW at once. What it does while the program starts counts as "not pressed". See [ESP32_S3_PLAN.md](docs/ESP32_S3_PLAN.md). |
| Two I2C jacks | I2C1 and I2C2 are separate buses | Each part gets a bus of its own while there is one; after that they share. The buses run at 100 kHz, because the board pulls them up to about 4.7 V and the modules pull them back down. |
| Motor pins are interleaved | The module's wiring is A1, B1, A2, B2 | `board.py` has the right pairs. All four pins rest LOW, so the motors coast. |
| Only what was checked | An older I2C module would put 4.7 V on the chip's pins | A part is not offered until it is in `parts` in `board.js`. |
| Soil is capacitive | Dry ≈ high ADC, wet ≈ low | Map raw ~3200→0%, ~1200→100%. Raw ≈ 0 is a cable fail. The new module still has to be measured. |
| MQ-2 noise | Single ADC reads swing | Average 16 samples with a short delay. |
| Copies only on shared jacks | I2C addresses, MD, radios and the board's own parts are there once | Parts for D1–D3, A1 and A2 can be added again: the copy keeps a number for life (`conn.n`), is named "Relay Module 2" and reads into `name2` variables. Others say "already on the board". See [partCopies.js](src/beginner-studio/domain/partCopies.js). |

No jack uses a strapping pin or shares a wire with another, and A1 and A2 are on ADC1, so WiFi does not switch them off.

### 3.4 The older board (Advanced only)

The Maker ESP32 (classic ESP32, CH340 or CP210x USB chip) has other jacks: ST, D13, 3D, D5, MD, I2C, A1–A4 and UART. Its pins are in [pin-map.js](static/extensions/makerEsp32/pin-map.js), which only the locked Advanced mode uses. Beginner Studio worked with it until 2026-12-23. Now it refuses that board, and moves projects saved for it (section 4.3).

---

## 4. Technical capability

The running system has four layers, plus the optional TinkerBit Cloud service (section 4.6). Cloud has its own SQLite database; nothing else stores application data.

```mermaid
flowchart LR
  pages[Static pages] --> auth[Google session]
  auth --> beginner[Beginner Studio]
  auth --> ide[Advanced IDE]
  auth --> iot[IoT Dashboard]
  beginner -- "MicroPython" --> repl[Web Serial raw REPL]
  repl --> board[TinkerBit firmware]
  ide --> compile
  compile --> flash[Web Serial flash]
  iot --> cloud[iot-api + Mosquitto]
```

### 4.1 Pages and hosting

Webpack writes several HTML apps into `build/` ([webpack.config.js](webpack.config.js)). The site runs on our own AWS server: nginx sends the files, and the small service in [services/site](services/site/readme.md) decides who may open which page. A push to `main` goes live there by itself. [vercel.json](vercel.json) holds the same routes and headers for the old copy on Vercel.

| URL | Built as | Purpose |
|-----|----------|---------|
| `/` | landing | Marketing |
| `/login` | login | Google sign-in |
| `/choose` | choose | Beginner vs Advanced |
| `/beginner` | beginnerStudio | Kit studio |
| `/ide` | IDE bundle | OpenBlock GUI (locked: redirects to `/beginner`) |
| `/iot`, `/iot/*` | iot | IoT Dashboard, full page (phone friendly) |

Local development is usually `http://127.0.0.1:8601`.

**Advanced mode lock.** One switch, `ADVANCED_MODE`, keeps the IDE closed unless it is set to `on`:

- [middleware.js](middleware.js) redirects `/ide`, `/ide.html` and the IDE example pages (`blocks-only.html`, `compatibility-testing.html`, `player.html`) to `/beginner` with a 302, before any sign-in check.
- webpack bakes the same value into the pages ([advanced-mode.js](src/lib/advanced-mode.js)). The IDE page sends itself to `/beginner` (this also covers local dev, which has no middleware), the Choose page shows Advanced as paused, and the Beginner menu hides "Switch mode".
- To unlock: add `ADVANCED_MODE=on` to [build.env](services/site/deploy/build.env) and to `/etc/tinkerbit-site/env` on the server, or run `ADVANCED_MODE=on npm start` locally. The IDE code and its build stay in place; the IDE build also copies `static/`, which Beginner needs for the bundled firmware.

[middleware.js](middleware.js) also runs on `/choose`, `/beginner`, `/ide`, and `/iot` for sign-in. If auth is on and the session cookie is missing, the request goes to `/login?next=...`. If auth is off, the pages open. If auth is on but `AUTH_SECRET` or `GOOGLE_CLIENT_ID` is missing, login fails closed.

`/api/compile` and `/api/compile/health` are not implemented in the frontend host. They are rewritten to the compile server. `/devices/*` and `/extensions/*` for the Advanced IDE are rewritten the same way.

### 4.2 Sign-in

| Step | File |
|------|------|
| Redirect to Google | [api/auth/google.mjs](api/auth/google.mjs) |
| Exchange code, set cookie | [api/auth/callback.mjs](api/auth/callback.mjs) |
| Who is signed in | [api/auth/me.mjs](api/auth/me.mjs) |
| Clear cookie | [api/auth/logout.mjs](api/auth/logout.mjs) |

[lib/auth/session.mjs](lib/auth/session.mjs) signs the session. After login, `next` may only be `/choose`, `/beginner`, `/ide`, or `/iot`. The choose page calls [src/lib/auth-client.js](src/lib/auth-client.js). On localhost it allows the page through without a session.

### 4.3 Beginner Studio internals

[src/beginner-studio/App.jsx](src/beginner-studio/App.jsx) is a shell: top bar (Build / Code), quick start, the active view, status bar, project library.

State lives in [src/beginner-studio/context/StudioContext.jsx](src/beginner-studio/context/StudioContext.jsx):

- `connections` — `{ id, moduleId, portId, pin, offsetX, offsetY, bendX, bendY }`  
- `program` — nested block tree (`children`, `elseChildren`)  
- `selectedModule` — module waiting for a jack click  
- `view` — `'build'` on first load and after a template load  
- theme, project name, palette filters  

[src/beginner-studio/hooks/useStudioActions.js](src/beginner-studio/hooks/useStudioActions.js) is the only place that mutates that state. Wiring is **select then click**, not drag-onto-a-port. BLE calls `connect` on `ONBOARD` immediately.

```mermaid
flowchart LR
  shelf[Shelf] --> select[selectModule]
  select --> jack[Compatible jack]
  jack --> conn[connections]
  palette[Palette] --> tree[program tree]
  conn --> gen[generatePython]
  tree --> gen
  gen --> code[Live code panel]
  code --> up[Upload]
```

| File | Role |
|------|------|
| [modules.js](src/beginner-studio/domain/modules.js) | Catalog: parts and their blocks |
| [board.js](src/beginner-studio/domain/board.js) | Everything about the board: jacks, GPIO, the parts that work, hint words, chip, firmware, drawing. The drawing comes from `module-test/components/` (`node module-test/tools/export-studio-art.mjs`); its positions were measured from a picture of the board and are all in [s3-layout.js](module-test/components/s3-layout.js) |
| [autosave.js](src/beginner-studio/domain/autosave.js) | Saves the project in the browser (`tb_beginner_project:<account>`), with the board's id. A project without that id, or with `maker-esp32`, is for the older board: it is moved, and kept as it was under `tb_beginner_project_old:<account>`. Nothing in Studio opens that copy yet. Signing out with "This is a shared computer" ticked removes both |
| [account/](src/beginner-studio/domain/account/), [useAccountProjects.js](src/beginner-studio/hooks/useAccountProjects.js) | The copy of the projects in the account (`/api/projects`, [lib/projects](lib/projects/)), for other computers. Sent 4 seconds after the last change; the browser stays the first place, so Studio works offline. `sync.js` never loses work: a project changed on two computers stays twice (“… (other computer)”), and one that was deleted elsewhere only goes when nothing was changed here. `content.js` leaves out the WiFi name, the email address and what the camera learned. The local dev server has an account of its own in `.dev-data`: a second browser is like another computer |
| [olderBoard.js](src/beginner-studio/domain/olderBoard.js) | Moves a project of the older board: which parts stay, get another jack, or are taken out with their blocks. [MovedProjectDialog.jsx](src/beginner-studio/components/layout/MovedProjectDialog.jsx) tells the student |
| [ports.js](src/beginner-studio/domain/ports.js) | What fits where, `pickPortForModule`, hints, where each jack is on screen |
| [tree.js](src/beginner-studio/domain/tree.js) | Append, nest, delete blocks |
| [pycodegen.js](src/beginner-studio/domain/pycodegen.js) | MicroPython `main.py` for the `tinkerbit` library (section 4.8). `StudioContext` keeps the text up to date as `generatedCode` |
| [templates.js](src/beginner-studio/domain/templates.js) | Named projects → connections + program. Those that need a part the board does not take are left out |
| [BoardCanvas.jsx](src/beginner-studio/components/build/BoardCanvas.jsx) | SVG board, ports, cables |
| [useBoardUpload.js](src/beginner-studio/hooks/useBoardUpload.js) | Connect (refuses another board); Upload over the REPL; Update board |
| [useSerialMonitor.js](src/beginner-studio/hooks/useSerialMonitor.js) | Board messages, drawn at most ten times a second (the board's own USB is much faster than a page can draw); Start restarts the board |

`main.py` imports `tinkerbit`, creates one object per wired part by jack name (`servo = tinkerbit.Servo("D1")`), prints `TinkerBit Beginner ready`, runs the setup lines, then loops over the program tree in `while True:`. GPIO numbers live only in the library's `board.py`. Details in section 4.8.

### 4.4 Advanced IDE internals

The IDE shell is [src/containers/gui.jsx](src/containers/gui.jsx) (OpenBlock VM + Blockly). The older board, the Maker ESP32, is a static extension:

| File | Role |
|------|------|
| [pin-map.js](static/extensions/makerEsp32/pin-map.js) | Its GPIO numbers |
| [blocks.js](static/extensions/makerEsp32/blocks.js) | Block shapes |
| [toolbox.js](static/extensions/makerEsp32/toolbox.js) | Digital, Analog, Motors, Stepper, I2C, Kit Sensors, Kit Outputs, Kit Radio, Blynk |
| [generator.js](static/extensions/makerEsp32/generator.js) | C++ per block, with the kit helpers |
| [translations.js](static/extensions/makerEsp32/translations.js) | Labels |

IR, reed and flame are LOW when triggered; PIR and LDR are HIGH. Pump, lock and buzzer blocks write LOW in setup so a relay does not click on at boot. The MPU6050 blocks add a small driver of their own on `Wire`. [maker-esp32-extension.test.js](test/unit/maker-esp32-extension.test.js) checks that every toolbox block has a shape, a label and a generator.

Unlike Beginner, the IDE does not stop two blocks from using pins that share a GPIO (D13 and the RFID reset are both GPIO 33).

Kit blocks force `Serial.begin(9600)`. Blynk blocks force `Serial.begin(115200)`. If both appear in one workspace, the last `Serial.begin` the generator writes wins. Match the console to that sketch.

### 4.5 Compile and flash

Used by the Advanced IDE (locked). Beginner skips this path (section 4.8). It shares only the serial port code and, for Update board, `esptool-flash.js`.

```mermaid
flowchart LR
  ui[Advanced IDE] --> client[compile-client.js]
  client --> rewrite["/api/compile"]
  rewrite --> api[compile-api]
  api --> cli[arduino-cli]
  cli --> bin[HEX or ESP images]
  bin --> port[Web Serial]
```

**Browser.** [src/lib/web-serial/compile-client.js](src/lib/web-serial/compile-client.js) POSTs `{ source, fqbn }` (3 minute timeout) and checks `/api/compile/health`.

[src/lib/web-serial/device-profiles.js](src/lib/web-serial/device-profiles.js):

| Board | FQBN | Flash | Monitor | Open for flash |
|-------|------|-------|---------|----------------|
| Uno | `arduino:avr:uno` | STK500 | 9600 | 115200 |
| Maker ESP32 | `esp32:esp32:esp32` | esptool | 9600 | 115200 |
| ESP32-S3 | `esp32:esp32:esp32s3` | esptool | 9600 | 115200 |

[src/lib/web-serial/upload-pipeline.js](src/lib/web-serial/upload-pipeline.js): refuse a second upload, compile, stop the monitor, close the port, flash, close again, notify the monitor.

ESP32 boot ([esptool-flash.js](src/lib/web-serial/esptool-flash.js)), in order:

1. Classic DTR/RTS reset  
2. Slower reset (laptop USB timing)  
3. USB-JTAG reset  
4. Manual BOOT (log: hold the button; 60 s timeout)

Flash baud stays **115200**. Faster rates fail on common CP210x chips; the ESP32-S3's own USB ignores the number and is much faster. Progress near 5% is bootloader connect, not compile.

[web-serial-port.js](src/lib/web-serial/web-serial-port.js) retries `open()` after a delay (Windows often fails if reopen is instant). It also follows a board that leaves USB and comes back: RESET does that on the ESP32-S3, which has its own USB. [errors.js](src/lib/web-serial/errors.js) maps “port busy”, “insecure origin”, and “failed to connect” into short sentences.

**Server.** [services/compile-api/server.js](services/compile-api/server.js) listens on localhost. `GET /health` → `{ ok: true }`. `POST /api/compile` accepts only the three FQBNs and a sketch up to 128 KB. It writes a temp sketch, runs `arduino-cli`, deletes the folder. Uno → HEX. ESP32 → flash images plus a cleared OTA-data region so the new app boots. Blynk headers add the Blynk library path if that folder exists on the machine. Sensor libraries (ESP32Servo, SSD1306, MFRC522, MAX3010x) must already be installed there.

> **Transport.** nginx hands `/api/compile` to the compiler on the same server, so sketches are encrypted all the way to it. Beginner's Cloud projects never send the WiFi password or device key to any server: they go to the board's `/config.json` over USB. `/devices/*` and `/extensions/*` are public static files on that server too.

### 4.6 TinkerBit Cloud (IoT)

Students add the onboard **TinkerBit Cloud** part in Beginner Studio. The board joins WiFi, talks MQTT to our broker, and shows up on `/iot`, where they see readings, flip dashboard switches and sliders, and get alerts. Pilot scale: about 100 boards on the existing EC2 host.

```mermaid
flowchart LR
  board[TinkerBit ESP32-S3] -- "MQTT TLS 8883 (or WSS 443)" --> mosq[Mosquitto + dynamic security]
  mosq -- "internal 1883" --> api[iot-api Node service]
  api --> db[(SQLite)]
  browser["/iot and Studio"] -- "/api/iot/*" --> nginx[nginx on our server]
  nginx --> api
  browser -- "wss live ticket" --> nginx
```

| Piece | Where | Notes |
|-------|-------|-------|
| Broker | [services/iot-api/deploy/mosquitto.conf](services/iot-api/deploy/mosquitto.conf) | One login and ACL `tb/<id>/#` per board; anonymous off; 4 KB packets |
| Service | [services/iot-api/](services/iot-api/) | HTTP API, live WebSocket, ingest, alert rules, rollups, backups. Runbook in its [readme](services/iot-api/readme.md) |
| Firmware | [cloud.py](firmware/micropython/lib/tinkerbit/cloud.py), [tbcloud.c](firmware/micropython/firmware/cmodules/tbcloud/tbcloud.c), `micropythonCloudConfig` in [pycodegen.js](src/beginner-studio/domain/pycodegen.js) | WiFi from Python; MQTT over TLS in the `tbcloud` C module (esp-mqtt on its own task, ISRG roots, WSS fallback on 443 behind strict firewalls, remembered on the board). Failsafe values when offline. Settings come from `/config.json`. Needs the TinkerBit firmware |
| Studio Cloud page | [CloudView.jsx](src/beginner-studio/components/cloud/CloudView.jsx), [useCloudSetup.js](src/beginner-studio/hooks/useCloudSetup.js), [cloudSecrets.js](src/beginner-studio/domain/cloudSecrets.js) | Opened by the top-bar "Cloud" button (asks to add the Cloud part first). One checklist: the project's Cloud board, WiFi, then upload and go live; each step shows a tick and a Change link once done. When set up, a live card beside it shows the board's readings and the controls the program uses, plus a QR code to the phone. Dashboards, alerts and board settings are only in TinkerBit Cloud (`/iot`), never inside Studio |
| Project's board | [BoardStep.jsx](src/beginner-studio/components/cloud/BoardStep.jsx) | Each project gets its own board, named after the project, made when the student presses Next. Using a board they already have is behind "Use a board I already have". A project keeps the board it used last |
| Control names | `nameControl` in [useCloudSetup.js](src/beginner-studio/hooks/useCloudSetup.js), [cloudPanel.js](src/beginner-studio/domain/cloudPanel.js) | "Names on your phone": the student names each dashboard switch and slider the program uses ("Pump" for Dashboard switch 1). Names are saved in the project's Cloud link (`cloud.labels`) and follow the project to another board. Studio sends them, with part names for readings, as the board's `labels` (`PATCH /devices/:id`); `/iot` shows them on tiles, settings and alert messages through `labelFor`. Tiles keep plain titles, so a rename shows at once |
| Add Cloud | [CloudAddDialog.jsx](src/beginner-studio/components/cloud/CloudAddDialog.jsx) | Adds the Cloud part (lists parts in the way), then opens the Cloud page |
| Going live | [useCloudLive.js](src/beginner-studio/hooks/useCloudLive.js), [cloudProgress.js](src/beginner-studio/domain/cloudProgress.js) | Reads the board's USB messages and polls the Cloud service after a Cloud upload |
| Dashboard | [src/iot/](src/iot/) | TinkerBit Cloud, in the brand look (light by default, dark in the account menu; tokens in [theme.js](src/iot/theme.js)). Boards list, one board page (controls first, then readings, chart, alerts with a "Tell me when…" rule builder, and board settings), widget grid (drag to move, drag the corner to resize, tap a tile for a settings panel with live preview; layout is a flowing grid so phones and desktops share it), alert rules, settings, data export/delete |
| Browser client | [src/lib/iot-api.js](src/lib/iot-api.js) | Same-origin `/api/iot/*` (nginx → `127.0.0.1:20114/iot/v1/*` on the server; the dev proxy goes to `127.0.0.1:20114` too) |

Rules the software enforces:

- **Every jack keeps working while Cloud is on.** A1 and A2 are on ADC1, which WiFi leaves alone.
- **Cloud and BLE cannot be in the same project** (radio and flash budget).
- **Secrets never sit in the program.** The WiFi password and the device key go into `/config.json`, written over USB at Upload and never shown or logged; uploading a project without Cloud removes an earlier project's `/config.json`. The device key stays in this browser's localStorage (per account); the WiFi password stays in sessionStorage unless "remember on this computer" is ticked. The server never sees the WiFi password.
- **Unsaved dashboard edits are never lost silently.** Switching boards, leaving TinkerBit Cloud from the top bar, or starting an upload asks first (`canLeave` in [router.js](src/iot/router.js)).
- **Telemetry** sends only the variables of input parts that the program actually reads, at most every 5 s. Dashboard controls arrive instantly (retained MQTT state with versions and acks).

Local development: `cd services/iot-api && npm run dev` (see its readme), then `npm start` here; the dev server proxies `/api/iot`.

### 4.7 Edge AI

Students teach the board to tell 2–4 things apart by recording examples, then use "If the AI thinks it is …" blocks. The model runs on the ESP32 itself; no server and no internet are involved. Three kinds: **Motion** (moves made with the MPU6050), **Sensors** (moments the wired sensors notice together, such as an empty room or someone at the door) and **Camera** (what the laptop's camera sees; see below).

How it runs:

- [tbai.py](firmware/micropython/tbai.py) on the board does the capture and the answering. Upload writes it to `/lib/tbai.py`, because it is not frozen into the firmware yet.
- [aiPython.js](src/beginner-studio/domain/ai/aiPython.js) writes the AI lines into `main.py` and the recorder, and makes `/ai_model.bin`.
- The browser and the board use the same steps. A shared fixture ([knn_cases.json](firmware/micropython/tests/fixtures/knn_cases.json)) is checked by jest and by pytest on the simulated board, so the browser's "Try it" and the board give the same answers.

| Piece | Where | Notes |
|-------|-------|-------|
| Page | [AiView.jsx](src/beginner-studio/components/ai/AiView.jsx) with [KindPicker.jsx](src/beginner-studio/components/ai/KindPicker.jsx), [BoardStep.jsx](src/beginner-studio/components/ai/BoardStep.jsx), [ThingCard.jsx](src/beginner-studio/components/ai/ThingCard.jsx) and [TryStep.jsx](src/beginner-studio/components/ai/TryStep.jsx) | Opened by the top-bar "Edge AI" button (its dot and tooltip say what is missing). Asks one thing first: motion, sensors or a ready-made project. Then three steps: get the board ready (one button connects it and puts the recorder on it), show it examples (a card with its own Record button for each thing; two come with a name), try it and use it. While the recorder is sent, this page shows how it goes, not the gold button (`teaching` in UploadContext) |
| Rules and limits | [aiKinds.js](src/beginner-studio/domain/ai/aiKinds.js) | Kinds, which readings Sensors uses (in a fixed sorted order), name checks, `aiProblem()` (the one next step, shown in the top bar and on Upload), Cloud keys `ai_<name>` |
| Saved state | [aiState.js](src/beginner-studio/domain/ai/aiState.js), [autosave.js](src/beginner-studio/domain/autosave.js), [useAiActions.js](src/beginner-studio/hooks/useAiActions.js) | `ai: {kind, things, samples, sig}` is saved with the project (autosave v1 with an optional field, so older tabs ignore it). One recording is one undo step; undo is paused while recording |
| Model | [knn.js](src/beginner-studio/domain/ai/knn.js) | 3 nearest neighbours on standardised features; a tie goes to the nearest. "Not sure" past 3× the usual same-thing gap. The check leaves out each example's whole recording, so near-copies do not count |
| Recorder | [useAiRecorder.js](src/beginner-studio/hooks/useAiRecorder.js), [aiLine.js](src/beginner-studio/domain/ai/aiLine.js) | "Put the recorder on the board" uploads a program that prints `TBAI1,…` lines: a hello every 2 s with the kind, parts signature and feature count; one `F` line per example; a movement level; `E,no_sensor`. It is `tbai.record()` as `main.py`. Record collects 10 examples and stops by itself; leaving the page or losing the board keeps what it got |
| Board code | [tbai.py](firmware/micropython/tbai.py) | Motion: 100 readings a second, a move starts when it jolts past a line and is kept for 1 s (200 ms from just before); 24 features (average, spread, lowest, highest of 6 axes). Sensors: 5 readings over about 1 s, averaged; Studio writes the read function for the parts on the board. `tbai.Model.classify()` repeats the browser's steps |
| Blocks | [condition.js](src/beginner-studio/domain/condition.js), [pycodegen.js](src/beginner-studio/domain/pycodegen.js) | "If the AI thinks it is" offers the things, Nothing (Motion only) and Not sure. The loop asks once per pass (`aiAnswer = ai.ask()`): Motion waits up to 2 s for a move, Sensors reads for about 1 s. An If about a removed thing becomes `if False:` and blocks Upload |

**Camera** needs no part, but the laptop does the looking, so it works only while Studio is open and the USB cable is in:

- [looks.js](src/beginner-studio/domain/ai/looks.js) lists what it can look for. `ai.look` is saved with the project; a project without it is `any`.

  | Look | How it is found | Taught with examples |
  |------|-----------------|----------------------|
  | `hand`, `body` | MediaPipe landmarks as 42 or 26 numbers that do not depend on place and size ([points.js](src/lib/vision/points.js)); the other hand counts too | Yes |
  | `colour`, `shape` | Own code: the biggest patch of a strong colour ([colour.js](src/lib/vision/colour.js)); the outline's corners ([shape.js](src/lib/vision/shape.js)) | No |
  | `objects` | MediaPipe object detector, 80 names ([objects.js](src/beginner-studio/domain/ai/objects.js)) | No |
  | `text` | [letters.js](src/lib/vision/letters.js) leaves only the ink, then Tesseract reads English ([words.js](src/lib/vision/words.js)) | No |
  | `any` | The middle square as 64 numbers ([picture.js](src/lib/vision/picture.js)): 52 from an image embedder, 12 about colours | Yes |

- [eye.js](src/lib/vision/eye.js) opens one look at a time and gives what it saw: numbers, points, a name and a box. The files are in [static/vision/1](static/vision/1/README.md) and [static/vision/text-1](static/vision/text-1/README.md); only those of the picked look are loaded, and the browser's Cache Storage keeps them. **Stay on MediaPipe 0.10.21**: newer versions send usage data to Google. There is no recognising of who someone is, on purpose.
- [CameraContext.jsx](src/beginner-studio/context/CameraContext.jsx) holds the one camera for teaching and for the program. It looks 5 times a second, an answer counts once two looks agree, and it goes off when no page or program needs it. Pictures are never saved or sent.
- [knn.js](src/beginner-studio/domain/ai/knn.js) gives all numbers of a picture one shared scale; with a scale each, background noise drowns what matters.
- The program asks (`tbai.Camera.ask()` prints `TBAI1,Q,<key>`, at most every 150 ms) and Studio answers `TBAI1,A,<number of the thing>`, 0 for nothing there, 9 for Not sure. With a look that finds a place, `,<x>,<y>,<size>` follow (0–100; left and right as in a mirror, up is more), and blocks can follow `ai.x`, `ai.y` and `ai.size` ([cameraLink.js](src/beginner-studio/domain/ai/cameraLink.js)). Studio never writes unasked, because without a program its text would land in the Python prompt. The key names the things in order, so a changed project says "Put it on my board" again. After 3 s without an answer the board says Not sure. Board messages leaves the questions out.
- [CameraDock.jsx](src/beginner-studio/components/ai/CameraDock.jsx) shows the picture and the answer beside a program that asks.

Rules the software enforces:

- **The learned examples never sit in the program.** Upload writes them to `/ai_model.bin`: a 16-byte header, then float32 means, scales and standardised examples, then one label byte per example (about 15 KB for 4 things × 40 examples). A project without AI blocks removes an earlier one. The board loads the file into `array("f")`, not lists, to save RAM.
- **Examples recorded with other parts cannot be mixed in.** Each recording carries the parts signature; when the parts change, the page asks to clear the old examples and Upload refuses until they are recorded again. Signatures end in `+py`, so examples from the Arduino recorder of the past are recorded again too.
- **Upload checks the AI first** (2 things, 10 examples each, matching parts) and offers "Open Edge AI" instead of uploading a program that cannot answer.
- **Cloud** gets one 0/1 reading per thing (`ai_wave` …), titled "AI: Wave" on the dashboard.

Templates: Magic Wand (motion, light and buzzer), Phone AI Alert (motion and Cloud) and four with the camera: Thumbs Up Light (taught), Hand Dimmer, Colour Switch and Magic Word (no examples needed). They come with the things named; the examples are recorded by the student. Room Mood waits for a sensor the board does not take yet.

### 4.8 MicroPython on the board (Beginner)

Beginner Studio writes MicroPython. Upload sends the program to the board over USB through the MicroPython raw REPL. There is no compile step and no server in the path, so uploads take seconds and keep working offline once the page has loaded. The board runs the **TinkerBit firmware**: MicroPython 1.24.1 for the ESP32-S3, with the `tinkerbit` kit library and two C modules built in.

```mermaid
flowchart LR
  tree[Wiring + program tree] --> py[generatePython]
  py --> panel[Code panel]
  py --> up[uploadMicroPython]
  up -- "raw REPL, base64 file writes" --> fs["/main.py, /boot.py, /config.json"]
  fs --> run[Soft reset runs main.py]
  menu[Update board] -- "esptool, SHA-256 checked" --> fw[TinkerBit firmware]
```

| Piece | Where | Notes |
|-------|-------|-------|
| Code generator | [pycodegen.js](src/beginner-studio/domain/pycodegen.js) | One object per wired part by jack name, values, setup lines, then `while True:` with the program tree. Each action prints a line (`LED: ON`). Programs that ask the Edge AI import `tbai` (section 4.7). `micropythonGaps()` lists what is not ported; today nothing is |
| Kit library | [firmware/micropython/lib/tinkerbit/](firmware/micropython/lib/tinkerbit/) | `VERSION` 0.3.0, `API` 2. `board.py` is the only file with GPIO numbers and jack rules. One cached object per jack, jack-ownership checks with friendly errors, friendly units, `stop_all()`. BLE (`ble.py`) and Cloud (`cloud.py`) included. The classes for parts without a jack on this board (RFID, heartbeat, HC-05, stepper, 4-channel relay) stay and say that they do not work with it |
| Firmware build | [firmware/micropython/firmware/](firmware/micropython/firmware/) | `build.sh` builds MicroPython 1.24.1 for our own board definition, [TINKERBIT_S3](firmware/micropython/firmware/boards/TINKERBIT_S3/), in Docker: 16 MB flash, 8 MB PSRAM, and the chip's USB Serial/JTAG as the console. `manifest.py` freezes the library in; `frozen/_boot.py` holds serial safe mode; C modules `tbsys` and `tbcloud`. The image is 1,741,952 bytes, with 17 % of the app partition free |
| Bundled firmware | [static/firmware/](static/firmware/) | `tinkerbit-esp32s3-v1.24.1.bin`, served with the site |
| Board check | [boardInfo.js](src/beginner-studio/micropython/boardInfo.js) | A `TB_INFO` line: language, MicroPython version, chip, firmware (`tinkerbit` or `stock`), library API and version. Any chip but the ESP32-S3 is refused. A board with another USB id is refused already when it is picked. A board that only prints the ESP32 boot text is reported as Arduino |
| Raw REPL link | [replLink.js](src/beginner-studio/micropython/replLink.js) | Ctrl-C, then the raw REPL; file writes as base64 in commands of about 2 KB, to `<name>.tmp` then renamed; hard reset ([restart-board.js](src/lib/web-serial/restart-board.js)); safe-mode recovery; soft reset into `main.py` |
| Upload | [upload.js](src/beginner-studio/micropython/upload.js), [libraryFiles.js](src/beginner-studio/micropython/libraryFiles.js) | Steps below. A hash stamp in `/tb_lib.txt` decides when the library files are written again |
| Update board | [installFirmware.js](src/beginner-studio/micropython/installFirmware.js), [UpdateBoardDialog.jsx](src/beginner-studio/components/layout/UpdateBoardDialog.jsx) | Account menu → Update board. Shows what the board runs. Fetches the bundled `.bin` (its file and SHA-256 are in `board.js`), checks its SHA-256, chip and partition table, reads the chip that is plugged in, and flashes it at `0x0` with [esptool-flash.js](src/lib/web-serial/esptool-flash.js). The board is restarted with its watchdog afterwards, because RTS leaves it in install mode when BOOT was held. The only place the firmware is installed |

**Upload, in order** ([upload.js](src/beginner-studio/micropython/upload.js)):

1. Enter the raw REPL (2.5 s). If the board does not answer, restart it in safe mode and try again. A board running Arduino gets "This board does not have MicroPython. Choose Update board…".
2. Read `TB_INFO`. Cloud projects need the TinkerBit firmware. A firmware whose library API differs from the page's (`FIRMWARE_API = 2`) asks for Update board (older) or a page reload (newer).
3. Remove leftover `.tmp` files (a cut cable can leave one), then call `tinkerbit.stop_all()`. Ctrl-C stops the Python code but not PWM, so without this a motor, servo or tone from the last program would keep going.
4. Write the library if its stamp changed. On the TinkerBit firmware only `/boot.py` and `/lib/tbai.py` (Edge AI, not frozen yet) are written, because the rest of the library is frozen in, and an old `/lib/tinkerbit` copy is removed. On stock MicroPython the whole library goes into `/lib`.
5. Cloud projects write `/config.json`; other projects remove an earlier one. Programs that ask the Edge AI write `/ai_model.bin`; other projects remove an earlier one.
6. Write `/main.py`, soft-reset into it, and watch 1.5 s for an error line, which Upload shows.

**On the board:**

- **Power-up safety.** `boot.py` drives the motor pins LOW, and also LOW the buzzers the last program used (the library lists them in `/tb_boot.json`), before `main.py` starts. The pins float as inputs before that.
- **Serial safe mode.** For 300 ms after every boot the board listens for `TB_SAFE`. If it arrives, `main.py` is skipped and the board answers `TB_SAFE_OK`. On the TinkerBit firmware this check lives in frozen `_boot.py`, so a student's files cannot break it; on stock MicroPython it is in `boot.py`. The page sends `TB_SAFE` for 2.5 s after a hard reset; a 500 ms burst failed 10 of 10 times on real boot timing. Safe mode does not use the BOOT button, because that is the kit's push button.
- **Its own USB.** The chip is the USB device, so RESET and a pulled cable make the port disappear and come back. [web-serial-port.js](src/lib/web-serial/web-serial-port.js) follows it. Windows passes RTS on only together with the next DTR, so a restart sets DTR again after each RTS ([restart-board.js](src/lib/web-serial/restart-board.js)).
- **Cloud after a soft reset.** A soft reset does not stop FreeRTOS tasks, so frozen `_boot.py` ends the last program's Cloud connection (`tbcloud.stop()`).

**Differences a teacher notices:**

- The code panel shows Python, and Copy copies it.
- There is no Stop button: Upload stops the last program first, and the monitor's Start restarts the board.
- Cloud settings go to the board over USB, not to a server.

**Status.** Measured on one real board on 2026-12-23, from Chrome 159 on Windows 11 ([RESULTS.md](firmware/micropython/RESULTS.md)):

- 100 uploads in a row, 10 of them ended by a hard reset: 100 of 100, 0.7 s each at the raw REPL. From Studio an upload takes about 2.5 s.
- Safe mode recovered 10 of 10 times. Opening the port does not reset the board.
- Update board takes 18 s.
- 8.3 MB of Python heap is free.
- RESET, a pulled cable and a board stuck in install mode all work.

Still open: the jacks with real modules, Cloud (memory and 24-hour stability), Edge AI with Motion and Sensors, most things its camera can look for, and macOS, ChromeOS and Linux. The migration notes are in [MIGRATION_EDGE_CASES.md](firmware/micropython/MIGRATION_EDGE_CASES.md).

**Tests.**

- Studio unit tests in [test/unit/beginner-studio/](test/unit/beginner-studio/):
  - `board.test.jsx`: the board file against `board.py`, what goes where, the ready-made projects
  - `older-project.test.jsx`: projects of the older board
  - `micropython-codegen.test.js`
  - `micropython-repl.test.js`
  - `board-returns.test.jsx`: RESET, a pulled cable, another board
  - `update-board.test.jsx`
  - `serial-monitor-restart.test.jsx`
  - `ai-python.test.js`
- The library has pytest suites in [firmware/micropython/tests/](firmware/micropython/tests/) against a simulated board ([board_sim.py](firmware/micropython/sim/board_sim.py)). They include every template's `main.py`, the Edge AI recorders and `tbai.py`. There are also Playwright tests of the test page (`tests/e2e/page.spec.js`).
- How to run them:
  - Studio: `npm run test:beginner`. It runs the files one at a time; on Windows, parallel jest workers fail to start.
  - Board: `python -m pytest tests -q` in `firmware/micropython/`. It needs `node` for the template programs.
  - [beginner-micropython.yml](.github/workflows/beginner-micropython.yml) runs both on every push to `main`. It builds the firmware on every push to `esp32-s3`, and on a manual run.

---

## 5. Failures, limits, and where to look

### 5.1 Common failures and what we already do

| What you see | Likely cause | What the app / you should do |
|--------------|--------------|------------------------------|
| Failed to open serial port | Arduino IDE monitor, another tab, or a stuck handle | Close other serial apps. Stop the in-app monitor. Unplug/replug. Connect retries the open. |
| Getting the board ready stays at 5% | DTR and RTS do not reach the chip: this laptop's USB driver, or the program on the board. Then nothing can switch it to download mode by itself | After 6 seconds Studio asks: hold BOOT, press RESET once, let go of BOOT. It goes on by itself with the board that comes back (`installFirmware.js`). |
| "This board needs MicroPython first" | New board, or one with an Arduino program | Account menu → Update board (once per board). |
| "This is another board" | Not a TinkerBit ESP32-S3, for example the older Maker ESP32 | Plug in the TinkerBit board. Nothing was written to the other one. |
| "Older TinkerBit firmware" / "newer TinkerBit firmware than this page" | The firmware's library API differs from the page's | Update board, or reload the page. |
| "Cloud needs the TinkerBit firmware" | Plain MicroPython on the board | Update board. |
| Nothing runs after RESET or plugging in | BOOT was held, so the board waits for an install | Press RESET on its own. |
| Advanced: serial empty or garbage | Baud mismatch | Kit sketches = 9600. Blynk = 115200. |
| DHT11 shows nothing | Polled too fast, or the module's pull-up is missing | 2 s wait and retries. See the module list in [ESP32_S3_PLAN.md](docs/ESP32_S3_PLAN.md). |
| Soil always 0% | Wrong jack or dead ADC | Percent map; raw printed; fail if raw ≈ 0. |
| MQ-2 jumps around | Single ADC sample | Average 16 samples. Heater needs about a minute. |
| Board resets when WiFi starts | 3.3 V dips: the schematic shows only 100nF at the regulator | Another USB port; then 10–22 µF across 3.3 V and GND ([ESP32_S3_PLAN.md](docs/ESP32_S3_PLAN.md)). |
| Cloud board never goes online | 5 GHz-only WiFi, login-page WiFi, eduroam, or wrong password | Serial monitor explains the WiFi reason code. Use 2.4 GHz or a phone hotspot. |
| Cloud board "keeps reconnecting" warning | Brown-out on USB power, or two boards flashed with the same key | Check cable/power; make a new key for one board. |
| Cloud board paused | It sent data too fast (flooding) | Add a Wait block, upload, press "Turn back on" in Settings. |
| MPU6050 not found | Cable not fully in I2C1 or I2C2, or a module at another address | The library tries 0x68 and 0x69 and says so in Board messages; it retries every 5 s. Edge AI shows "cannot find the motion sensor". |
| Edge AI always says Not sure | Moves done differently from the recordings, or parts changed | Record more examples the way it will be used; the check on the Edge AI page shows which things get mixed up. |

### 5.2 Technical limits

- The firmware's library API (2) must match the page.  
- TinkerBit firmware: 1.74 MB, with 17 % of the app partition left for growth.  
- Advanced's Arduino compile: payload max 128 KB; compile timeout 3 minutes; only Uno, ESP32, and ESP32-S3 FQBNs.  
- Projects are saved in the browser and in the account (4.3). What the camera learned stays in the browser, so it has to be shown again on another computer.  
- Cloud: 2.4 GHz WPA2-Personal or open WiFi only (no captive portals or Enterprise); readings every 5 s at most; 6 controls per board (`switch1..4`, `slider1..2`).  
- Upload needs a secure context (HTTPS or localhost) and a Chromium browser.  
- Edge AI: 2–4 things, 10–40 examples each, names up to 16 letters; up to 8 for camera looks that need no examples. The camera works only with Studio open and the cable in. Text is English in big printed letters; shapes need a plain background; colours change with the light. The recorder replaces the student's program until the next Upload. Sound is not a kind yet.

### 5.3 Repository map

| Topic | Path |
|-------|------|
| Page build | [webpack.config.js](webpack.config.js) |
| Website on our server: routes, headers, sign-in, updates | [services/site/](services/site/) |
| Login gate | [middleware.js](middleware.js) |
| Google session | [api/auth/](api/auth/), [lib/auth/session.mjs](lib/auth/session.mjs) |
| Beginner Studio | [src/beginner-studio/](src/beginner-studio/) |
| Advanced IDE | [src/containers/gui.jsx](src/containers/gui.jsx) |
| Maker kit Blockly | [static/extensions/makerEsp32/](static/extensions/makerEsp32/) |
| Browser flash | [src/lib/web-serial/](src/lib/web-serial/) |
| MicroPython upload, board check, Update board | [src/beginner-studio/micropython/](src/beginner-studio/micropython/) |
| The board: jacks, pins, parts, firmware | [src/beginner-studio/domain/board.js](src/beginner-studio/domain/board.js) |
| Its drawing | [module-test/components/](module-test/components/) |
| MicroPython code generator | [src/beginner-studio/domain/pycodegen.js](src/beginner-studio/domain/pycodegen.js) |
| TinkerBit library, firmware build, simulator, hardware results | [firmware/micropython/](firmware/micropython/) |
| CI for Beginner and the board code | [.github/workflows/beginner-micropython.yml](.github/workflows/beginner-micropython.yml) |
| Bundled firmware | [static/firmware/](static/firmware/) |
| Sketch compile | [services/compile-api/server.js](services/compile-api/server.js) |
| Cloud service, broker, deploy | [services/iot-api/](services/iot-api/) |
| IoT Dashboard (full page) | [src/iot/](src/iot/) |
| Cloud firmware | [cloud.py](firmware/micropython/lib/tinkerbit/cloud.py) + [tbcloud](firmware/micropython/firmware/cmodules/tbcloud/) |
| Edge AI (model, recorder, firmware) | [src/beginner-studio/domain/ai/](src/beginner-studio/domain/ai/), [src/beginner-studio/components/ai/](src/beginner-studio/components/ai/) |

This file is the product document for TinkerBit: what it offers, how a person uses it, how the kit is wired, how programs reach the board (MicroPython upload, or compile and flash), and what we already do when hardware or USB does not behave.
