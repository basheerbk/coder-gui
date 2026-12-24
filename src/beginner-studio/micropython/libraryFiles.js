/* eslint-disable import/no-unresolved */
// The TinkerBit library lives in firmware/micropython, where its pytest suite runs.
// Loaded with a dynamic import(), so only an upload pulls it in.
import tinkerbitInit from '!!raw-loader!../../../firmware/micropython/lib/tinkerbit/__init__.py';
import tinkerbitBoard from '!!raw-loader!../../../firmware/micropython/lib/tinkerbit/board.py';
import tinkerbitCloud from '!!raw-loader!../../../firmware/micropython/lib/tinkerbit/cloud.py';
import tinkerbitRc522 from '!!raw-loader!../../../firmware/micropython/lib/tinkerbit/rc522.py';
import tinkerbitMax30102 from '!!raw-loader!../../../firmware/micropython/lib/tinkerbit/max30102.py';
import tinkerbitBle from '!!raw-loader!../../../firmware/micropython/lib/tinkerbit/ble.py';
import ssd1306 from '!!raw-loader!../../../firmware/micropython/lib/ssd1306.py';
import tbaiPy from '!!raw-loader!../../../firmware/micropython/tbai.py';
import tbbuttonPy from '!!raw-loader!../../../firmware/micropython/tbbutton.py';
import tbclockPy from '!!raw-loader!../../../firmware/micropython/tbclock.py';
import bootPy from '!!raw-loader!../../../firmware/micropython/boot.py';
/* eslint-enable import/no-unresolved */

const files = [
    {path: '/lib/tinkerbit/__init__.py', text: tinkerbitInit},
    {path: '/lib/tinkerbit/board.py', text: tinkerbitBoard},
    {path: '/lib/tinkerbit/cloud.py', text: tinkerbitCloud},
    {path: '/lib/tinkerbit/rc522.py', text: tinkerbitRc522},
    {path: '/lib/tinkerbit/max30102.py', text: tinkerbitMax30102},
    {path: '/lib/tinkerbit/ble.py', text: tinkerbitBle},
    {path: '/lib/ssd1306.py', text: ssd1306},
    // Edge AI (tbai) is not frozen into the firmware yet, so it is a file on every board.
    {path: '/lib/tbai.py', text: tbaiPy},
    // Quick presses of a button: the firmware's library misses them while a program waits.
    {path: '/lib/tbbutton.py', text: tbbuttonPy},
    // The board's clock for the Cloud: the firmware does not set it.
    {path: '/lib/tbclock.py', text: tbclockPy},
    {path: '/boot.py', text: bootPy}
];

// FNV-1a over every file: any library change reinstalls it on the next upload.
const fnv1a = texts => {
    let hash = 0x811c9dc5;
    texts.forEach(text => {
        for (let i = 0; i < text.length; i++) {
            hash ^= text.charCodeAt(i);
            hash = Math.imul(hash, 0x01000193) >>> 0;
        }
    });
    return hash.toString(16).padStart(8, '0');
};

// The TinkerBit firmware has the library frozen in; only boot.py (relays off at power-up),
// Edge AI, quick button presses and the clock are files.
const firmwareFiles = files.filter(file =>
    ['/boot.py', '/lib/tbai.py', '/lib/tbbutton.py', '/lib/tbclock.py'].indexOf(file.path) !== -1);

const stampOf = (prefix, list) => `${prefix}-${fnv1a(list.map(file => `${file.path}\n${file.text}`))}`;

/** {files, stamp} for stock MicroPython, {firmwareFiles, firmwareStamp} on our firmware. */
const library = {
    files,
    stamp: stampOf('studio', files),
    firmwareFiles,
    firmwareStamp: stampOf('fw', firmwareFiles)
};

export default library;
