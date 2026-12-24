/*
 * The TinkerBit ESP32-S3, the board Studio is for. Everything about the board itself is here, so the
 * rest of Studio never names a jack, a GPIO or a chip:
 *
 *   id, name       id is saved with each project and is ID in the library's board.py
 *   ports          the jacks: {id, label, kind, signal, pin, pins, ...}
 *                    label    the name printed on the board, shown on screen
 *                    library  its name in the tinkerbit library, when that is not the label
 *                    takes    sorts of part that fit (neededKind in ports.js)
 *                    about    what the jack is for
 *                    side     the board edge the plug enters from
 *   parts          ids of the parts that work with the board (modules.js)
 *   builtIn        parts of that list the board also has itself, for a student without the module:
 *                  part id → port id
 *   notes          extra words after a part's description
 *   prefer         the jacks Studio tries when it wires a part itself, best first: by part id,
 *                  else by sort of part
 *   goesInto       where each sort of part goes, as a sentence
 *   chip           name (as esptool says it), id (esp_image_header_t.chip_id) and machine, what
 *                  MicroPython's sys.implementation._machine ends with
 *   usbVendorId    the chip's own USB
 *   baud           Web Serial asks for one; the chip's own USB ignores it
 *   firmware       the .bin Update board installs
 *   drawing        size, colors, scale, jacks, spots (the board's own parts, by port id), traces, leds and
 *                  scene for the build view. The artwork is assets/hub/board.svg
 *
 * Source of truth: Schematic_tinkerbit_2026-12-23.pdf, written up in docs/ESP32_S3_PLAN.md. The
 * library's copy of the pins is firmware/micropython/lib/tinkerbit/board.py; board.test.jsx checks
 * that they agree.
 *
 * What to know about it:
 *   - A1 and A2 are on ADC1, so WiFi does not switch them off. Their 1k + 100nF filter is too slow
 *     for anything but analog sensors.
 *   - D1–D3 have two signal wires with 10k pull-downs, so the distance sensor fits any of them. A
 *     button that only connects its wire to GND reads the same pressed or not; the library's Button
 *     says what works.
 *   - I2C1 and I2C2 are two separate buses.
 *   - No jack uses a strapping pin, and none shares a wire with another.
 *   - There is no jack for the stepper, the RFID reader or the HC-05.
 *   - The LED and the button are modules for D1–D3. The board also has its own: the USR light and the
 *     BOOT button.
 *   - The schematics of the LED, button and knob modules have not been checked yet. The knob is left out
 *     until then: it could put the jack's 4.7 V on A1 or A2.
 */

import {HUB_SCALE} from '../../../module-test/components/jack-layout.js';
import {
    COLORS,
    LEDS,
    S3,
    S3_JACKS,
    SPOTS,
    TRACES
} from '../../../module-test/components/s3-layout.js';

const sideOf = id => S3_JACKS.find(jack => jack.id === id).side;

const dJack = (id, pin3, pin4) => ({
    id,
    label: id,
    kind: 'digital',
    signal: 'digital',
    pin: pin3,
    pins: [pin3, pin4],
    ultra: {trig: pin3, echo: pin4},
    takes: ['digital', 'ultra'],
    about: `${id}: for the LED, button, servo, distance sensor and more`,
    side: sideOf(id)
});

const analogJack = (id, pin) => ({
    id,
    label: id,
    kind: 'analog',
    signal: 'analog',
    pin,
    pins: [pin],
    adc: 1,
    takes: ['analog'],
    about: `${id}: for the soil or gas sensor`,
    side: sideOf(id)
});

const i2cJack = (id, sda, scl) => ({
    id,
    label: id,
    kind: 'i2c',
    signal: 'i2c',
    pin: sda,
    pins: [sda, scl],
    takes: ['i2c'],
    about: `${id}: for the OLED screen or motion sensor`,
    side: sideOf(id)
});

// The board's own light and button. Only their own part goes there (builtIn).
const ownPart = (id, label, pin, about) => ({
    id,
    label,
    kind: 'onboard',
    signal: 'digital',
    pin,
    pins: [pin],
    takes: [],
    about,
    side: 'bottom'
});

const ports = [
    i2cJack('I2C1', '8', '9'),
    i2cJack('I2C2', '41', '42'),
    dJack('D1', '17', '18'),
    dJack('D2', '14', '21'),
    dJack('D3', '39', '40'),
    analogJack('A1', '1'),
    analogJack('A2', '2'),
    // MIC (I2S in: SCK, WS, SD) and AMP (I2S out: BCLK, LRC, DIN) wait for their parts.
    {
        id: 'MIC',
        label: 'MIC',
        kind: 'mic',
        signal: 'digital',
        pin: '4',
        pins: ['4', '5', '6'],
        takes: ['mic'],
        about: 'MIC: for the digital microphone',
        side: sideOf('MIC')
    },
    {
        id: 'AMP',
        label: 'AMP',
        kind: 'amp',
        signal: 'digital',
        pin: '15',
        pins: ['15', '16', '7'],
        takes: ['amp'],
        about: 'AMP: for the speaker',
        side: sideOf('AMP')
    },
    {
        id: 'MD',
        label: 'MD',
        kind: 'motor',
        signal: 'motor',
        pin: '10',
        pins: ['10', '11', '12', '13'],
        // DRV8833, interleaved on the cable: pin 3 A1, 4 B1, 5 A2, 6 B2.
        motors: {
            A: {in1: '10', in2: '12'},
            B: {in1: '11', in2: '13'}
        },
        takes: ['motor'],
        about: 'MD: for the motor driver',
        side: sideOf('MD')
    },
    // The NET light (GPIO 48) is not here: it is kept for showing Cloud's state.
    ownPart('USR', 'USR', '47', 'USR: the light on the board'),
    Object.assign(ownPart('BTN', 'BOOT', '0', 'BOOT: the button on the board'), {library: 'BTN'}),
    {
        id: 'ONBOARD',
        label: 'ESP',
        kind: 'onboard',
        signal: 'onboard',
        pin: '-',
        pins: [],
        takes: ['onboard'],
        about: 'Bluetooth built into the board',
        side: 'bottom'
    }
];

const board = {
    id: 'tinkerbit-s3',
    name: 'TinkerBit ESP32-S3',
    ports,
    // Only modules checked against this board (docs/ESP32_S3_PLAN.md, "The parts").
    parts: [
        'btn', 'led', 'relay', 'buzzer', 'servo', 'l293d', 'oled', 'mq2', 'soil', 'dht', 'ultra', 'ir', 'ldr', 'flame',
        'mpu6050', 'ble', 'cloud'
    ],
    builtIn: {led: 'USR', btn: 'BTN'},
    notes: {
        led: 'No LED module? Use the USR light on the board.',
        btn: 'No button module? Use BOOT on the board.'
    },
    prefer: {
        i2c: ['I2C1', 'I2C2'],
        motor: ['MD'],
        ultra: ['D1', 'D2', 'D3'],
        analog: ['A1', 'A2'],
        digital: ['D1', 'D2', 'D3']
    },
    goesInto: {
        i2c: name => `The ${name} goes into I2C1 or I2C2`,
        motor: name => `The ${name} goes into MD`,
        ultra: () => 'The distance sensor goes into D1, D2 or D3',
        analog: name => `The ${name} goes into A1 or A2`,
        digital: name => `The ${name} goes into D1, D2 or D3`
    },
    chip: {name: 'ESP32-S3', id: 9, machine: /\bESP32S3$/},
    usbVendorId: 0x303A,
    baud: 115200,
    // MicroPython v1.24.1 for boards/TINKERBIT_S3 (firmware/micropython/firmware), built by GitHub
    // Actions from 4668f540.
    firmware: {
        url: '/static/firmware/tinkerbit-esp32s3-v1.24.1.bin',
        name: 'TinkerBit firmware (MicroPython 1.24.1)',
        sha256: '8587c00323476149d7943f185f9b9805cbe60dd44c444137bc29fcd3c474bd16'
    },
    drawing: {
        size: S3,
        colors: COLORS,
        scale: HUB_SCALE,
        jacks: S3_JACKS,
        spots: SPOTS,
        traces: TRACES,
        leds: LEDS,
        scene: {x: -262, y: -60, w: 727, h: 482}
    }
};

export default board;
