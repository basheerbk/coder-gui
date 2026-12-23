/*
 * The Maker ESP32 RJ11 hub. What each field means: see index.js.
 *
 * Jack → GPIO (signal pin used by single-wire modules listed first). The library's copy is
 * firmware/micropython/lib/tinkerbit/board.py; boards.test.js checks that they agree.
 *   STEPPER  IO12, IO13, IO14, IO27
 *   D13/D12  IO33
 *   3D       IO32 SS, IO33 RST, IO34 MISO (input-only)
 *   D5       IO25 Echo (RJ pin 2), IO26 Trig (RJ pin 3); pins 4–5 NC.
 *   MD1      RJ: 1=VCC, 2=IO17, 3=IO5, 4=IO18, 5=IO19, 6=GND
 *            Motor A = IO17+IO5 | Motor B = IO18+IO19
 *   I2C      IO21 SDA, IO22 SCL (I2C1 is the same bus)
 *   A1       IO4
 *   A2/A0    IO15  (strapping)
 *   A3/A1    IO2   (strapping)
 *   A4/A0    IO0   (BOOT / strapping)
 *
 * RC522 SPI bus (not on D5 — HC-SR04 keeps 25/26):
 *   SCK=16, MOSI=23 on-board; SS/RST/MISO via 3D jack.
 * D13 and 3D both use IO33 — mutually exclusive.
 *
 * UART (HC-05): RX=GPIO3 TX=GPIO1 — shared with USB serial @ 9600.
 */

import {
    ESP_MODULE,
    HUB,
    HUB_PORTS,
    HUB_SCALE,
    LEDS,
    TRACES
} from '../../../../module-test/components/hub-layout.js';

import {HUB_JACK} from '../hubJacks';

// Where a jack is on the drawing: its id there, and the board edge its plug enters from.
const onHub = id => {
    const jack = HUB_PORTS.find(p => p.id === HUB_JACK[id]);
    return {hub: jack.id, side: jack.side};
};

const A_JACKS = ['A1', 'A2', 'A3', 'A4'];

const analogJack = (id, pin, extra) => Object.assign({
    id,
    label: id,
    kind: 'analog',
    signal: 'analog',
    pin,
    pins: [pin],
    adc: 2,
    takes: ['analog', 'digital'],
    about: `${id}: for sensors like the knob, mic or soil sensor`
}, onHub(id), extra);

const i2cJack = id => Object.assign({
    id,
    label: id,
    kind: 'i2c',
    signal: 'i2c',
    pin: '21',
    pins: ['21', '22'],
    takes: ['i2c'],
    about: `${id}: for the OLED screen, heartbeat or motion sensor`,
    refuses: `${id} is for the OLED screen, heartbeat or motion sensor`
}, onHub(id));

const ports = [
    analogJack('A4', '0', {
        strapping: true,
        boot: true,
        about: 'A4: if Upload acts up, unplug the part here (it shares the BOOT button)'
    }),
    {
        id: 'D5',
        label: 'D5',
        kind: 'digital',
        signal: 'digital',
        pin: '25',
        pins: ['25', '26'],
        // HC-SR04 kit cable: RJ pin2 → Echo, RJ pin3 → Trig (swapped vs silk order).
        // Echo must never be OUTPUT — driving it heats the module.
        ultra: {trig: '26', echo: '25'},
        // Only the HC-SR04: a plain on/off part here can hold Trig HIGH or fight Echo.
        takes: ['ultra'],
        about: 'D5: for the distance sensor, or a button, light or motor',
        refuses: 'D5 is saved for the distance sensor',
        ...onHub('D5')
    },
    {
        id: 'STEPPER',
        label: 'ST',
        kind: 'stepper',
        signal: 'stepper',
        pin: '12',
        pins: ['12', '13', '14', '27'],
        strapping: true,
        takes: ['stepper'],
        about: 'ST: for the stepper motor',
        refuses: 'ST is only for the stepper motor',
        ...onHub('STEPPER')
    },
    analogJack('A1', '4'),
    {
        id: 'D13',
        label: 'D13',
        kind: 'digital',
        signal: 'digital',
        pin: '33',
        pins: ['33'],
        takes: ['digital'],
        about: 'D13: for buttons, lights, motors and more',
        refuses: 'D13 is busy because the card reader in 3D uses the same wire. Unplug it first.',
        ...onHub('D13')
    },
    i2cJack('I2C'),
    i2cJack('I2C1'),
    {
        id: 'MD',
        label: 'MD',
        kind: 'motor',
        signal: 'motor',
        pin: '17',
        pins: ['17', '5', '18', '19'],
        // Dual H-bridge: Motor A = IO17/IO5, Motor B = IO18/IO19
        motors: {
            A: {in1: '17', in2: '5'},
            B: {in1: '18', in2: '19'}
        },
        takes: ['motor'],
        about: 'MD: for the motor driver or the 4-switch relay',
        refuses: 'MD is for the motor driver or the 4-switch relay',
        ...onHub('MD')
    },
    analogJack('A3', '2', {strapping: true}),
    analogJack('A2', '15', {strapping: true}),
    // HC-05 Classic Bluetooth UART (shares USB Serial pins)
    {
        id: 'UART',
        label: 'UART',
        kind: 'uart',
        signal: 'uart',
        pin: '3',
        pins: ['3', '1'],
        uart: {rx: '3', tx: '1'},
        takes: ['uart'],
        about: 'UART: for the HC-05 Bluetooth module',
        refuses: 'UART is only for the HC-05 Bluetooth module',
        ...onHub('UART')
    },
    {
        id: '3D',
        label: '3D',
        kind: 'spi',
        signal: 'digital',
        pin: '32',
        pins: ['32', '33', '34'],
        inputOnly: ['34'],
        spi: {ss: '32', rst: '33', miso: '34', sck: '16', mosi: '23'},
        takes: ['spi'],
        about: '3D: for the RFID card reader',
        refuses: '3D is only for the RFID card reader',
        ...onHub('3D')
    },
    // Built-in ESP32 radios — tap the ESP32 module itself; its card sits below the board
    {
        id: 'ONBOARD',
        label: 'ESP',
        kind: 'onboard',
        signal: 'onboard',
        pin: '-',
        pins: [],
        takes: ['onboard'],
        about: 'Bluetooth built into the board',
        refuses: 'This spot is for Bluetooth, built into the board',
        hub: null,
        side: 'bottom'
    }
];

const makerEsp32 = {
    id: 'maker-esp32',
    name: 'Maker ESP32',
    looks: '13 jacks, including STEPPER and UART',
    ports,
    aliases: {D4: 'D5'},
    // D13 and 3D are both wired to GPIO 33.
    conflicts: {
        'D13': ['3D'],
        '3D': ['D13']
    },
    // A1–A4 sit on ESP32 ADC2, which stops working while WiFi is on.
    cloudOff: {jacks: A_JACKS, words: 'A1–A4'},
    parts: [
        'btn', 'pot', 'led', 'relay', 'buzzer', 'pump', 'solenoid', 'servo', 'l293d', 'relay4', 'stepper', 'oled',
        'mq2', 'mic', 'pulse', 'soil', 'dht', 'ultra', 'ir', 'pir', 'reed', 'ldr', 'flame', 'water', 'mpu6050',
        'rfid', 'ble', 'cloud', 'hc05'
    ],
    builtIn: {},
    notes: {cloud: '(A ports turn off)'},
    prefer: {
        uart: ['UART'],
        i2c: ['I2C', 'I2C1'],
        motor: ['MD'],
        stepper: ['STEPPER'],
        spi: ['3D'],
        ultra: ['D5'],
        analog: A_JACKS,
        digital: ['D13'].concat(A_JACKS),
        // GPIO33 (D13) is unreliable for DHT one-wire on ESP32 — prefer A1 (IO4).
        dht: ['A1', 'A2', 'A3', 'D13']
    },
    goesInto: {
        uart: () => 'The HC-05 goes into the UART port',
        i2c: name => `The ${name} goes into I2C or I2C1`,
        motor: name => `The ${name} goes into MD`,
        stepper: () => 'The stepper motor goes into ST',
        spi: () => 'The RFID card reader goes into 3D',
        ultra: () => 'The distance sensor only fits in D5',
        analog: name => `The ${name} goes into one of the A ports (A1–A4)`
    },
    chip: {name: 'ESP32', id: 0, machine: /\bESP32$/},
    usbVendorId: null,
    // Stage B: MicroPython v1.24.1 for ESP32_GENERIC with the tinkerbit library, TB_SAFE in
    // _boot.py and the tbcloud module built in (firmware/micropython/firmware).
    firmware: {
        url: '/static/firmware/tinkerbit-esp32-v1.24.1.bin',
        name: 'TinkerBit firmware (MicroPython 1.24.1)',
        sha256: '23236190daa1651be541aed2769e77ddbdd25fa95a97493e8611d6de0ea9a822',
        address: 0x1000
    },
    arduinoDevice: 'arduinoEsp32',
    drawing: {
        size: HUB,
        scale: HUB_SCALE,
        jacks: HUB_PORTS,
        spots: {ONBOARD: Object.assign({cardX: ESP_MODULE.x + (ESP_MODULE.w / 2)}, ESP_MODULE)},
        traces: TRACES,
        leds: LEDS,
        scene: {x: -270, y: -200, w: 750, h: 600}
    }
};

export default makerEsp32;
