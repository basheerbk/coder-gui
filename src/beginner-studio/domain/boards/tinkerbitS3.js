/*
 * The TinkerBit ESP32-S3 board. What each field means: see index.js.
 *
 * Source of truth: Schematic_tinkerbit_2026-12-23.pdf, written up in docs/ESP32_S3_PLAN.md. The
 * library's copy of the pins is firmware/micropython/firmware/boards/TINKERBIT_S3/tinkerbit/board.py;
 * boards.test.js checks that they agree.
 *
 * Different from the Maker ESP32:
 *   - A1 and A2 are on ADC1, so WiFi does not switch them off. Their 1k + 100nF filter is too slow
 *     for anything but analog sensors.
 *   - D1–D3 have two signal wires with 10k pull-downs, so the distance sensor fits any of them. A
 *     push button would read as pressed all the time.
 *   - I2C1 and I2C2 are two separate buses.
 *   - No jack uses a strapping pin, and none shares a wire with another.
 *   - There is no jack for the stepper, the RFID reader or the HC-05.
 *   - There are no LED and button modules for it. The LED is the board's USR light and the button is
 *     its BOOT button.
 */

import {HUB_SCALE} from '../../../../module-test/components/hub-layout.js';
import {
    LEDS,
    S3,
    S3_JACKS,
    SPOTS,
    TRACES
} from '../../../../module-test/components/s3-layout.js';

// Where a jack is on the drawing: the board edge its plug enters from.
const onBoard = id => ({hub: id, side: S3_JACKS.find(jack => jack.id === id).side});

const dJack = (id, pin3, pin4) => ({
    id,
    label: id,
    kind: 'digital',
    signal: 'digital',
    pin: pin3,
    pins: [pin3, pin4],
    ultra: {trig: pin3, echo: pin4},
    takes: ['digital', 'ultra'],
    about: `${id}: for the servo, buzzer, distance sensor and more`,
    ...onBoard(id)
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
    ...onBoard(id)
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
    ...onBoard(id)
});

// The board's own light and button.
const ownPart = (id, label, pin, about) => ({
    id,
    label,
    kind: 'onboard',
    signal: 'digital',
    pin,
    pins: [pin],
    takes: ['onboard'],
    about,
    refuses: about,
    hub: null,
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
        ...onBoard('MIC')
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
        ...onBoard('AMP')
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
        ...onBoard('MD')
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
        hub: null,
        side: 'bottom'
    }
];

const tinkerbitS3 = {
    id: 'tinkerbit-s3',
    name: 'TinkerBit ESP32-S3',
    looks: '10 jacks, including MIC and AMP',
    ports,
    aliases: {},
    conflicts: {},
    cloudOff: {jacks: [], words: ''},
    // Only modules checked against this board (docs/ESP32_S3_PLAN.md, "The parts").
    parts: [
        'btn', 'led', 'relay', 'buzzer', 'servo', 'l293d', 'oled', 'mq2', 'soil', 'dht', 'ultra', 'ir', 'ldr', 'flame',
        'mpu6050', 'ble', 'cloud'
    ],
    builtIn: {led: 'USR', btn: 'BTN'},
    notes: {led: '(USR on the board)', btn: '(BOOT on the board)'},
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
    // MicroPython v1.24.1 for boards/TINKERBIT_S3 (firmware/micropython/firmware), built by GitHub
    // Actions from 4668f540. The same extras as the Maker ESP32's.
    firmware: {
        url: '/static/firmware/tinkerbit-esp32s3-v1.24.1.bin',
        name: 'TinkerBit firmware (MicroPython 1.24.1)',
        sha256: '8587c00323476149d7943f185f9b9805cbe60dd44c444137bc29fcd3c474bd16',
        address: 0x0
    },
    arduinoDevice: null,
    drawing: {
        size: S3,
        scale: HUB_SCALE,
        jacks: S3_JACKS,
        spots: SPOTS,
        traces: TRACES,
        leds: LEDS,
        scene: {x: -262, y: -60, w: 750, h: 460}
    }
};

export default tinkerbitS3;
