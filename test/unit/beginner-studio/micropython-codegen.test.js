import {
    PY_CLASS,
    generatePython,
    micropythonCloudConfig
} from '../../../src/beginner-studio/domain/pycodegen';
import board from '../../../src/beginner-studio/domain/board';
import {MODULES} from '../../../src/beginner-studio/domain/modules';
import {TEMPLATES, templateById} from '../../../src/beginner-studio/domain/templates';

const conn = (id, moduleId, portId, extra) => Object.assign({id, moduleId, portId, pin: '-'}, extra);
const ifBlock = (params, children, elseChildren) => ({
    uid: 'if1',
    type: 'if_then',
    params,
    children: children || [],
    elseChildren: elseChildren || []
});
const ledOn = {uid: 'l1', type: 'set_on', cid: 'c2', params: {on: true}};
const JACKS = board.ports.map(port => port.library || port.label);

describe('MicroPython for every template', () => {
    test('every block is known and parts only name jacks', () => {
        TEMPLATES.forEach(t => {
            const code = generatePython(t.connections, t.program);
            expect(code).not.toMatch(/unknown block/);
            expect(code).not.toMatch(/not on the board/);
            expect(code).not.toMatch(/\bmachine\b|\bPin\(/);
            (code.match(/tinkerbit\.\w+\("([^"]+)"\)/g) || []).forEach(made => {
                expect(JACKS).toContain(made.match(/"([^"]+)"/)[1]);
            });
            expect(code).toMatch(/\nwhile True:\n {4}\S/);
        });
    });

    test('every part of the kit has a class in the library', () => {
        // Cloud is not a part with a jack: the program calls tinkerbit.cloud for it.
        expect(MODULES.map(m => m.id).filter(id => !PY_CLASS[id])).toEqual(['cloud']);
    });

    test('button lamp reads the button, then checks it', () => {
        const t = templateById('button-lamp');
        const code = generatePython(t.connections, t.program);
        expect(code).toContain('btn = tinkerbit.Button("D1")');
        const read = code.indexOf('buttonState = int(btn.pressed())');
        expect(read).toBeGreaterThan(-1);
        expect(read).toBeLessThan(code.indexOf('if buttonState:'));
    });
});

describe('MicroPython blocks', () => {
    const wires = [conn('c1', 'btn', 'BTN'), conn('c2', 'led', 'USR')];

    test('an empty program still loops', () => {
        expect(generatePython(wires, []))
            .toMatch(/while True:\n {4}# Add blocks in the Code tab\n {4}time\.sleep_ms\(100\)/);
    });

    test('an If with nothing inside gets pass, and an empty else is left out', () => {
        const code = generatePython(wires, [ifBlock({sensor: 'buttonState', op: 'is', value: 0})]);
        expect(code).toMatch(/if buttonState:\n {8}pass/);
        expect(code).not.toContain('else:');
    });

    test('comparisons, else and repeat', () => {
        const gas = [conn('g1', 'mq2', 'A2'), conn('c2', 'led', 'USR')];
        const program = [{
            uid: 'r',
            type: 'repeat',
            params: {count: 3},
            children: [ifBlock({sensor: 'gasLevel', op: '>=', value: 2000}, [ledOn], [
                {uid: 'l2', type: 'set_on', cid: 'c2', params: {on: false}}
            ])]
        }];
        const code = generatePython(gas, program);
        expect(code).toContain('for _ in range(3):');
        expect(code).toContain('        gasLevel = mq2.read()');
        expect(code).toContain('        if gasLevel >= 2000:');
        expect(code).toContain('            led.on()');
        expect(code).toContain('        else:');
        expect(code).toContain('            led.off()');
    });

    test('a second copy of a part gets its own names', () => {
        const two = [conn('c1', 'ir', 'D1'), conn('c3', 'ir', 'D3', {n: 2}), conn('c2', 'led', 'USR')];
        const code = generatePython(two, [ifBlock({sensor: 'obstacleNear2', op: 'is', value: 0}, [ledOn])]);
        expect(code).toContain('ir2 = tinkerbit.Obstacle("D3")');
        expect(code).toContain('obstacleNear2 = int(ir2.detected())');
        expect(code).toContain('if obstacleNear2:');
    });

    test('jack names follow the library, not the words printed on the board', () => {
        const code = generatePython(wires.concat([conn('b', 'ble', 'ONBOARD')]), []);
        expect(code).toContain('btn = tinkerbit.Button("BTN")');
        expect(code).toContain('ble = tinkerbit.Ble("ESP")');
        expect(code).not.toMatch(/BOOT|ONBOARD/);
    });

    test('active-low sensors use detected()', () => {
        const code = generatePython([conn('i1', 'ir', 'D1'), conn('c2', 'led', 'USR')], [
            ifBlock({sensor: 'obstacleNear', op: 'is', value: 0}, [ledOn])
        ]);
        expect(code).toContain('ir = tinkerbit.Obstacle("D1")');
        expect(code).toContain('obstacleNear = int(ir.detected())');
    });

    test('floats print with two decimals', () => {
        const code = generatePython([conn('d1', 'dht', 'D1')], [
            {uid: 'v', type: 'serial_var', params: {varName: 'temperature'}}
        ]);
        expect(code).toContain('temperature = 0.0');
        expect(code).toContain('print("%.2f" % temperature)');
    });

    test('a value can drive brightness', () => {
        const code = generatePython([conn('g1', 'mq2', 'A2'), conn('c2', 'led', 'USR')], [
            {uid: 'b', type: 'set_brightness', cid: 'c2', params: {brightnessVar: 'gasLevel'}}
        ]);
        expect(code).toContain('gasLevel = mq2.read()');
        expect(code).toContain('led.brightness(min(4095, max(0, int(gasLevel))) * 255 // 4095)');
    });

    test('a value is followed over its own scale; one that is not there is not followed', () => {
        const wired = [conn('k1', 'pot', 'A1'), conn('s1', 'soil', 'A2'), conn('v1', 'servo', 'D1'), conn('c2', 'led', 'D2')];
        const codeFor = (type, cid, params) => generatePython(wired.concat(conn('w', 'cloud', 'ONBOARD')), [
            {uid: 'b', type, cid, params}
        ]);
        expect(codeFor('set_angle', 'v1', {angle: 90, angleVar: 'knobValue'}))
            .toContain('servo.angle(min(4095, max(0, int(knobValue))) * 180 // 4095)');
        expect(codeFor('set_brightness', 'c2', {brightnessVar: 'soilMoisture'}))
            .toContain('led.brightness(min(100, max(0, int(soilMoisture))) * 255 // 100)');
        expect(codeFor('set_brightness', 'c2', {brightnessVar: 'cloudSlider1'}))
            .toContain('led.brightness(min(100, max(0, int(cloud.slider(1)))) * 255 // 100)');
        expect(codeFor('set_angle', 'v1', {angle: 45, angleVar: 'gasLevel'})).toContain('servo.angle(45)');
    });

    test('Fade goes through every level and back', () => {
        const fade = params => generatePython([conn('c2', 'led', 'D1')], [{uid: 'f', type: 'fade', cid: 'c2', params}])
            .split('while True:\n')[1]
            .split('\n')
            .filter(Boolean)
            .map(l => l.slice(4));
        const up = [
            'for level in range(0, 256, 3):',
            '    led.brightness(level)',
            '    time.sleep_ms(12)'
        ];
        const down = ['for level in range(255, -1, -3):'].concat(up.slice(1));
        expect(fade({way: 'up', ms: 1000})).toEqual(up.concat('print("LED: fade up 1000ms")'));
        expect(fade({way: 'down', ms: 1000})).toEqual(down.concat('print("LED: fade down 1000ms")'));
        expect(fade({way: 'both', ms: 2000})).toEqual(up.concat(down, 'print("LED: fade up and down 2000ms")'));
        // A tampered or empty block is the block as it comes from the shelf.
        const {params} = MODULES.find(m => m.id === 'led').actions.find(a => a.type === 'fade');
        expect(fade({way: 'constructor', ms: '1); import os'})).toEqual(fade(params));
        expect(fade({})).toEqual(fade(params));
        expect(fade({way: 'up', ms: 0})[3]).toBe('print("LED: fade up 200ms")');
    });

    test('text from the student is a safe Python string', () => {
        const nasty = 'He said "hi"\\\n\'); import os #';
        const code = generatePython(wires, [{uid: 'p', type: 'serial_print', params: {text: nasty}}]);
        expect(code).toContain(`print(${JSON.stringify(nasty)})`);
        expect(code.split('\n').filter(l => l.indexOf('import') === 0)).toEqual(['import time', 'import tinkerbit']);
    });

    test('a tampered block type cannot break out of its comment', () => {
        const code = generatePython(wires, [{uid: 'x', type: 'oops\nimport os', params: {}}]);
        expect(code).toMatch(/ {4}# .*oops\?import os/);
        expect(code.split('\n').filter(l => /^\s*import/.test(l))).toEqual(['import time', 'import tinkerbit']);
    });

    test('hand-typed conditions of old projects carry over only when they are plain comparisons', () => {
        const ir = [conn('c1', 'btn', 'BTN'), conn('i1', 'ir', 'D2'), conn('c2', 'led', 'USR')];
        const ok = generatePython(ir, [ifBlock({condition: 'buttonState && !obstacleNear || false'}, [ledOn])]);
        expect(ok).toContain('if buttonState and not obstacleNear or False:');
        const bad = generatePython(ir, [ifBlock({condition: '__import__("os").remove("main.py")'}, [ledOn])]);
        expect(bad).toContain('if False:');
        expect(bad).not.toContain('__import__');
    });

    test('an If about a thing the AI does not know any more is never true', () => {
        const wired = [conn('r', 'rfid', 'D1'), conn('c2', 'led', 'USR')];
        const program = [
            ifBlock({sensor: 'rfidUid', op: 'is', value: 0}, [ledOn]),
            ifBlock({sensor: 'aiAnswer', op: 'is', value: 'gone'}, [ledOn])
        ];
        const code = generatePython(wired, program, {ai: {kind: 'sensors', things: [], samples: [], sig: null}});
        expect(code).toContain('# This If asks the AI about something it does not know any more');
        expect(code).toContain('    if False:');
        expect(code).toContain('if len(rfidUid) > 0:');
    });
});

describe('MicroPython Bluetooth', () => {
    test('it advertises its first name from the start and sends at most 20 characters', () => {
        const code = generatePython([conn('b', 'ble', 'ONBOARD')], [
            {uid: 'a', type: 'ble_advertise', cid: 'b', params: {name: 'Desk "Lamp"'}},
            {uid: 's', type: 'ble_send', cid: 'b', params: {text: 'This text is longer than twenty'}}
        ]);
        expect(code).toContain('ble = tinkerbit.Ble("ESP")');
        expect(code.indexOf('ble.advertise("Desk \\"Lamp\\"")')).toBeLessThan(code.indexOf('while True:'));
        expect(code).toContain('    ble.advertise("Desk \\"Lamp\\"")\n    print("BLE advertising: Desk \\"Lamp\\"")');
        expect(code).toContain('    ble.send("This text is longer ")');
        expect(generatePython([conn('b', 'ble', 'ONBOARD')], [])).toContain('ble.advertise("TinkerBit")');
    });
});

// Studio does not offer these yet: the board has no jack for them, or no module was checked with it.
// How their programs look stays tested; the jacks here only stand in.
describe('MicroPython for parts that wait for a jack', () => {
    test('the stepper moves by steps, at a speed it can do', () => {
        const code = generatePython([conn('s1', 'stepper', 'MD')], [
            {uid: 's', type: 'stepper_move', cid: 's1', params: {steps: -50, rpm: 99}}
        ]);
        expect(code).toContain('stepper = tinkerbit.Stepper("MD")');
        expect(code).toContain('stepper.move(-50, 60)');
    });

    test('a card is read before the If that looks for it, and cleared when there is none', () => {
        const code = generatePython([conn('r', 'rfid', 'D1'), conn('c2', 'led', 'USR')], [
            ifBlock({sensor: 'rfidUid', op: 'is', value: 0}, [ledOn])
        ]);
        expect(code).toContain('rfid = tinkerbit.Rfid("D1")');
        expect(code).toContain('rfidUid = ""');
        expect(code).toContain([
            '    rfidUid = rfid.card()',
            '    if rfidUid:',
            '        print("RFID UID=" + rfidUid)',
            '    else:',
            '        print("RFID: no card")'
        ].join('\n'));
        expect(code.indexOf('rfidUid = rfid.card()')).toBeLessThan(code.indexOf('if len(rfidUid) > 0:'));
    });

    test('the heartbeat reads as BPM, 0 and a pause while the sensor is not answering', () => {
        const code = generatePython([conn('h', 'pulse', 'I2C1'), conn('o', 'oled', 'I2C1')], [
            {uid: 'n', type: 'show_number', cid: 'o', params: {varName: 'heartRate'}}
        ]);
        expect(code).toContain('pulse = tinkerbit.Heartbeat("I2C1")');
        expect(code).toContain([
            '    heartRate = pulse.bpm()',
            '    if heartRate < 0:',
            '        heartRate = 0',
            '        print("HW-605 not ready")',
            '        time.sleep_ms(500)',
            '    else:',
            '        print("HW-605 BPM=" + str(heartRate))'
        ].join('\n'));
        expect(code).toContain('oled.show(str(heartRate))');
    });

    test('HC-05 keeps the last message', () => {
        const code = generatePython([conn('h', 'hc05', 'D1'), conn('c2', 'led', 'USR')], [
            {uid: 'r', type: 'hc05_read', cid: 'h', params: {}},
            ifBlock({sensor: 'hc05Line', op: 'is', value: 0}, [
                {uid: 's', type: 'hc05_send', cid: 'h', params: {text: 'got "it"'}}
            ])
        ]);
        expect(code).toContain('hc05 = tinkerbit.HC05("D1")');
        expect(code).toContain([
            '    _line = hc05.read_line()',
            '    if _line is not None:',
            '        hc05Line = _line.strip()',
            '        print("HC-05 RX=" + hc05Line)',
            '    else:',
            '        print("HC-05: no data")'
        ].join('\n'));
        expect(code).toContain('if len(hc05Line) > 0:');
        expect(code).toContain('hc05.send("got \\"it\\"")');
    });
});

describe('MicroPython Cloud', () => {
    const cloudConn = conn('k', 'cloud', 'ONBOARD');
    const ultra = conn('u', 'ultra', 'D1');

    test('Cloud starts after the parts, from /config.json, with no secrets in main.py', () => {
        const code = generatePython([ultra, cloudConn], []);
        expect(code).toContain('from tinkerbit import cloud');
        expect(code.indexOf('ultra = tinkerbit.Ultrasonic("D1")')).toBeLessThan(code.indexOf('cloud.begin()'));
        expect(code.indexOf('cloud.begin()')).toBeLessThan(code.indexOf('while True:'));
        expect(code).not.toMatch(/password|token|wifi_ssid|config\.json/i);
    });

    test('readings the program uses are sent after every pass, invalid ones as None', () => {
        const program = [
            ifBlock({sensor: 'distance', op: '<', value: 20}, [ledOn]),
            ifBlock({sensor: 'buttonState', op: 'is', value: 0}, [ledOn])
        ];
        const code = generatePython([ultra, conn('c1', 'btn', 'BTN'), conn('c2', 'led', 'USR'), cloudConn], program);
        const loop = code.slice(code.indexOf('while True:'));
        expect(loop).toContain('    cloud.set("distance", distance if distance >= 0 else None)');
        expect(loop).toContain('    cloud.set("buttonState", buttonState)');
        expect(loop.indexOf('if distance < 20:')).toBeLessThan(loop.indexOf('cloud.set("distance"'));
        expect(code).not.toContain('cloud.set("knobValue"');
    });

    test('dashboard switches and sliders are read where the program uses them', () => {
        const program = [
            ifBlock({sensor: 'cloudSwitch2', op: 'is', value: 0}, [ledOn]),
            ifBlock({sensor: 'cloudSlider1', op: '>', value: 50}, [ledOn]),
            {uid: 'v', type: 'serial_var', params: {varName: 'cloudSlider2'}}
        ];
        const code = generatePython([conn('c2', 'led', 'USR'), cloudConn], program);
        expect(code).toContain('if cloud.switch(2):');
        expect(code).toContain('if cloud.slider(1) > 50:');
        expect(code).toContain('print(str(cloud.slider(2)))');
        expect(code).not.toMatch(/\bcloudSwitch2\b|\bcloudSlider1\b/);
    });

    test('alerts are cut to 120 characters and stay safe strings; Send now sends', () => {
        const text = `"); import os #${'x'.repeat(200)}`;
        const code = generatePython([cloudConn], [
            {uid: 'a', type: 'cloud_alert', params: {text}},
            {uid: 's', type: 'cloud_send_now', params: {}}
        ]);
        expect(code).toContain(`cloud.alert(${JSON.stringify(text.slice(0, 120))})`);
        expect(code).toContain('    cloud.send()');
        expect(code.split('\n').filter(l => /^\s*import/.test(l))).toEqual(['import time', 'import tinkerbit']);
    });

    test('Cloud blocks without the Cloud part are left as comments', () => {
        const alert = {uid: 'a', type: 'cloud_alert', params: {text: 'hi'}};
        const code = generatePython([conn('c2', 'led', 'USR')], [alert]);
        expect(code).not.toContain('cloud.');
        expect(code).toContain('# cloud_alert: Cloud is not on the board');
    });

    test('/config.json carries the WiFi, device and timing the board needs', () => {
        const secrets = {ssid: 'Café "Lab"', password: 'te\\st wifi', token: `tbd_${'T'.repeat(43)}`};
        expect(micropythonCloudConfig({deviceId: 'd_abcdefghij', intervalSec: 2}, secrets)).toEqual({
            wifi_ssid: 'Café "Lab"',
            wifi_password: 'te\\st wifi',
            host: 'api.tinkerbit.io',
            port: 8883,
            ws_path: '/mqtt',
            device_id: 'd_abcdefghij',
            token: secrets.token,
            interval_sec: 5,
            min_interval_sec: 5
        });
        expect(micropythonCloudConfig({deviceId: 'd_abcdefghij'}, {ssid: 'Open', token: 't'}).wifi_password).toBe('');
    });
});
