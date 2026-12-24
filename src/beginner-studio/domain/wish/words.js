import {TEMPLATES} from '../templates';

import {wishPart} from './kit';

/**
 * A wish understood by its words, without an AI: "turn on the light when it gets dark". It knows one sensor
 * and up to three things that happen, and says so when that is not enough. The result has the form of an AI's
 * answer (kit.js), so it goes through the same checks.
 */

// In order: the first that fits is the sensor. `is` for yes or no, else a comparison with a usual number.
const SENSORS = [
    {part: 'btn', words: /\b(button|press(es|ed|ing)?|push(es|ed|ing)?)\b/, is: true, when: 'the button is pressed'},
    {part: 'flame', words: /\b(fire|flames?|burn(s|ing)?|candle)\b/, is: true, when: 'the flame sensor sees a flame'},
    {part: 'mq2', words: /\b(gas|smoke|smoky)\b/, op: '>', number: 700, when: 'there is gas or smoke'},
    {part: 'soil', words: /\b(soil|plants?|garden|dry)\b/, op: '<', number: 40, unit: /(\d+)\s*(%|percent)/, when: 'the soil is drier than # %'},
    {part: 'dht', of: 'humidity', words: /\b(humid(ity)?|damp|wet air)\b/, op: '>', number: 70, unit: /(\d+)\s*(%|percent)/, when: 'the air is damper than # %'},
    {part: 'dht', of: 'temperature', words: /\b(hot|warm(er)?|cold(er)?|temperature|heat|degrees?)\b/, op: '>', number: 30, low: /\b(cold(er)?|cool(er)?|below|under|less)\b/, lowNumber: 18,
        unit: /(\d+)\s*(°|degrees?|c\b)/, when: 'it is warmer than # degrees', whenLow: 'it is colder than # degrees'},
    {part: 'ir', words: /\b(obstacle|in front of)\b/, is: true, when: 'something is in front of the sensor'},
    {part: 'ultra', words: /\b(distance|close(r)?|near(by|er)?|comes?|coming|approach(es)?|park(ing)?|far|\d+\s*cm)\b/, op: '<', number: 20, unit: /(\d+)\s*(cm|centimet)/, when: 'something is closer than # cm'},
    {part: 'mpu6050', of: 'shakeLevel', words: /\b(shak(e|es|en|ing)|mov(e|es|ed)|earthquake)\b/, op: '>', number: 40, when: 'it is shaken'},
    {part: 'mpu6050', of: 'tiltAngle', words: /\b(tilt(s|ed)?|lean(s|ed)?)\b/, op: '>', number: 30, unit: /(\d+)\s*(°|degrees?)/, when: 'it is tilted more than # degrees'},
    {part: 'pot', words: /\b(knob|dial|potentiometer)\b/, op: '>', number: 2000, when: 'the knob is turned up'},
    // Last: "light" alone is the LED.
    {part: 'ldr', words: /\b(dark(ness)?|night|sunset|evening|light sensor)\b/, is: true, when: 'it is dark'}
];

const BLINK = /\b(blink(s|ing)?|flash(es|ing)?)\b/;
const FADE = /\b(fad(e|es|ing)|breath(e|es|ing)|slowly)\b/;
const FOLLOW = /\b(follow(s)?|control(s)?|dim(s|mer)?|bright(er|ness)?|speed|angle)\b/;
const NOT_THIS = /\b(phone|app|internet|wifi|camera|photo|voice|music|song|count(er|s|ing)?|clock|timer|score|\d+ times)\b/;

const lamp = id => [{do: 'set_on', part: id, on: true}];
const lampOff = id => [{do: 'set_on', part: id, on: false}];

// What can happen: `on` and `off` blocks, and how it reads in a sentence.
const THINGS = [
    {part: 'buzzer', words: /\b(beep(s|ing)?|buzz(es|er)?|alarm|ring(s)?|sounds?|siren|noise)\b/, on: id => [{do: 'beep', part: id, seconds: 0.2}], off: () => [], says: 'the buzzer beeps'},
    {part: 'servo', words: /\b(servo|door|gate|barrier|arm|lid|wave(s)?)\b/, on: id => [{do: 'set_angle', part: id, angle: 90}], off: id => [{do: 'set_angle', part: id, angle: 0}], says: 'the servo turns'},
    {part: 'l293d', words: /\b(motor|fan|wheels?|car|propeller|spin(s|ning)?)\b/, on: id => [{do: 'motor_speed', part: id, speed: 200}], off: id => [{do: 'motor_stop', part: id}], says: 'the motor spins'},
    {part: 'relay', words: /\b(relay|pump|water(s)? (the|my))\b/, on: lamp, off: lampOff, says: 'the relay switches on'},
    {part: 'oled', words: /\b(screen|display(s)?|show(s)?|oled)\b/, screen: true, says: 'the screen shows it'},
    {part: 'led', words: /\b(led|lights?|lamp|glow(s)?|shine(s)?|blink(s|ing)?|flash(es|ing)?)\b/, on: lamp, off: lampOff, says: 'the LED lights up'}
];

const FOLLOWERS = {led: 'set_brightness', servo: 'set_angle', l293d: 'motor_speed'};

const joined = list => (list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`);
const capital = text => text.charAt(0).toUpperCase() + text.slice(1);

/**
 * @param {string} wish what the student typed
 * @returns {?object} an answer for projectFrom, or null when the words are not enough
 */
const answerFromWords = wish => {
    const text = ` ${String(wish || '').toLowerCase()} `;
    if (NOT_THIS.test(text)) {
        return null;
    }
    const sensor = SENSORS.find(s => s.words.test(text));
    // "light sensor" names the sensor, not a light.
    const rest = text.replace(/\b(light|motion|distance|sound) sensor\b/g, ' ');
    const things = THINGS.filter(t => t.words.test(rest)).slice(0, 3);
    // Not half of the wish: a part this board does not have is no detail.
    if (!things.length || things.concat(sensor || []).some(x => !wishPart(x.part))) {
        return null;
    }
    const parts = (sensor ? [{id: `${sensor.part}1`, part: sensor.part}] : []).concat(things.map(t => ({id: `${t.part}1`, part: t.part})));
    const name = capital(things.map(t => ({led: 'light', l293d: 'motor', oled: 'screen'}[t.part] || t.part)).join(' and '));

    if (!sensor) {
        const led = things.length === 1 && things[0].part === 'led';
        if (led && FADE.test(text)) {
            return {say: 'The LED fades to bright and back, again and again.', name: 'Fading Light', parts, program: [{do: 'fade', part: 'led1', way: 'both', seconds: 2}]};
        }
        if (led && BLINK.test(text)) {
            return {say: 'The LED blinks on and off.', name: 'Blinking Light', parts, program: [{do: 'blink', part: 'led1', seconds: 0.5}]};
        }
        if (led) {
            return {say: 'The LED stays on.', name: 'Light', parts, program: lamp('led1')};
        }
        return null;
    }

    const id = `${sensor.part}1`;
    const of = sensor.of ? `${id}.${sensor.of}` : id;
    const pause = {do: 'wait', seconds: sensor.part === 'dht' ? 2.5 : 0.1};
    const follower = things.find(t => FOLLOWERS[t.part]);
    if (sensor.part === 'pot' && follower && !BLINK.test(text) && (FOLLOW.test(text) || !/\bwhen|if\b/.test(text))) {
        return {
            say: `Turn the knob, and ${follower.part === 'led' ? 'the LED gets brighter or dimmer' : follower.says.replace(/(turns|spins)$/, '$1 with it')}.`,
            name: `Knob ${name}`,
            parts: [parts[0], {id: `${follower.part}1`, part: follower.part}],
            program: [{do: FOLLOWERS[follower.part], part: `${follower.part}1`, follow: of}, pause]
        };
    }

    const low = Boolean(sensor.low) && sensor.low.test(text);
    const given = sensor.unit && text.match(sensor.unit);
    const number = given ? Number(given[1]) : (low ? sensor.lowNumber : sensor.number);
    const test = sensor.is ? {is: true} : {op: low ? '<' : sensor.op, number};
    const doing = things.filter(t => !t.screen);
    const program = things.filter(t => t.screen).map(() => (sensor.is ? null : {do: 'show_number', part: 'oled1', of})).filter(Boolean);
    const screenOnly = sensor.is && doing.length < things.length;
    const blink = BLINK.test(text);
    if (doing.length || screenOnly) {
        const lane = key => doing.reduce((all, t) => all.concat(
            key === 'on' && t.part === 'led' && blink ? [{do: 'blink', part: 'led1', seconds: 0.2}] : t[key](`${t.part}1`)
        ), screenOnly ? [{do: 'show_text', part: 'oled1', text: key === 'on' ? 'Yes!' : 'Waiting'}] : []);
        program.push(Object.assign({do: 'if', of}, test, {then: lane('on'), else: lane('off')}));
    }
    const says = things.map(t => (t.part === 'led' && blink ? 'the LED blinks' : t.says));
    const when = (low ? sensor.whenLow : sensor.when).replace('#', number);
    return {
        say: doing.length || screenOnly ? `When ${when}, ${joined(says)}.` : `The screen shows the ${sensor.of || {ultra: 'distance', soil: 'soil moisture', mq2: 'gas level', pot: 'knob'}[sensor.part] || 'number'}.`,
        name,
        parts,
        program: program.concat([pause])
    };
};

const STOP_WORDS = /^(the|and|when|with|that|this|make|want|turn|have|gets?|something|project|build|from|into|your|will|can)$/;

/** Ready-made projects that share the most words with the wish. */
const closeTo = (wish, limit = 3) => {
    const words = (String(wish || '').toLowerCase().match(/[a-z]{3,}/g) || []).filter(w => !STOP_WORDS.test(w));
    return TEMPLATES.map((tpl, i) => {
        // The name says best what a project is.
        const score = [tpl.name, tpl.name, tpl.description].reduce((sum, text) => sum +
            words.filter(w => text.toLowerCase().indexOf(w.replace(/(ing|es|s)$/, '')) !== -1).length, 0);
        return {tpl, i, score};
    }).filter(x => x.score > 0)
        .sort((a, b) => (b.score - a.score) || (a.i - b.i))
        .slice(0, limit)
        .map(x => x.tpl);
};

export {answerFromWords, closeTo};
