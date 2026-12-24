/**
 * The blocks a wish can use and what may be in them. One table for the description the AI gets (kit.js) and
 * for the check of what comes back (answer.js), so the two never disagree. The limits are those of the
 * block sentences (ProgramBlock.jsx).
 *
 * A field: {key, kind, ...}. `key` is its name in an answer, `to` its name in the block when that differs.
 *   bool    fallback
 *   number  min, max, fallback, follow: the block's setting for "follows a sensor"
 *   seconds like number, stored in milliseconds
 *   choice  of, fallback
 *   text    max, fallback, any: in any language (the board's own screen and Bluetooth know plain letters only)
 *   value   a reading, such as "dht1.humidity"
 */
const SECONDS = {kind: 'seconds', key: 'seconds', to: 'ms'};

const PART_BLOCKS = {
    set_on: [{key: 'on', kind: 'bool', fallback: true}],
    set_brightness: [{key: 'brightness', kind: 'number', min: 0, max: 255, fallback: 128, follow: 'brightnessVar'}],
    blink: [Object.assign({min: 0.02, max: 60, fallback: 0.5}, SECONDS)],
    fade: [
        {key: 'way', kind: 'choice', of: ['up', 'down', 'both'], fallback: 'both'},
        Object.assign({min: 0.2, max: 60, fallback: 2}, SECONDS)
    ],
    beep: [Object.assign({min: 0.02, max: 10, fallback: 0.2}, SECONDS)],
    set_angle: [{key: 'angle', kind: 'number', min: 0, max: 180, fallback: 90, follow: 'angleVar'}],
    motor_speed: [
        {key: 'motor', kind: 'choice', of: ['A', 'B'], fallback: 'A'},
        {key: 'dir', kind: 'choice', of: ['forward', 'backward'], fallback: 'forward'},
        {key: 'speed', kind: 'number', min: 0, max: 255, fallback: 180, follow: 'speedVar'}
    ],
    motor_stop: [],
    show_text: [{key: 'text', kind: 'text', max: 40, fallback: 'Hello'}],
    show_number: [{key: 'of', kind: 'value', to: 'varName'}],
    print_gas: [],
    print_soil: [],
    print_climate: [],
    ble_advertise: [{key: 'name', kind: 'text', max: 20, fallback: 'TinkerBit'}],
    ble_send: [{key: 'text', kind: 'text', max: 20, fallback: 'Hello'}],
    cloud_alert: [{key: 'text', kind: 'text', max: 120, fallback: 'Check on me!', any: true}],
    cloud_send_now: []
};

/** Blocks that need no part. `repeat` and `if` hold other blocks. */
const FREE_BLOCKS = {
    wait: {type: 'wait', fields: [{key: 'seconds', kind: 'number', min: 0, max: 3600, fallback: 1}]},
    repeat: {type: 'repeat', fields: [{key: 'times', to: 'count', kind: 'number', min: 1, max: 1000, fallback: 3}]},
    write: {type: 'serial_print', fields: [{key: 'text', kind: 'text', max: 60, fallback: 'Hello'}]},
    write_value: {type: 'serial_var', fields: [{key: 'of', kind: 'value', to: 'varName'}]}
};

export {FREE_BLOCKS, PART_BLOCKS};
