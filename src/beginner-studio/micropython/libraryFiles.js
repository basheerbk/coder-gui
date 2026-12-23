/* eslint-disable import/no-unresolved */
// The TinkerBit library lives in firmware/micropython, where its pytest suite runs.
// Loaded with a dynamic import() so jest and the Arduino path never pull it in.
import tinkerbitInit from '!!raw-loader!../../../firmware/micropython/lib/tinkerbit/__init__.py';
import tinkerbitCloud from '!!raw-loader!../../../firmware/micropython/lib/tinkerbit/cloud.py';
import tinkerbitRc522 from '!!raw-loader!../../../firmware/micropython/lib/tinkerbit/rc522.py';
import tinkerbitMax30102 from '!!raw-loader!../../../firmware/micropython/lib/tinkerbit/max30102.py';
import tinkerbitBle from '!!raw-loader!../../../firmware/micropython/lib/tinkerbit/ble.py';
import ssd1306 from '!!raw-loader!../../../firmware/micropython/lib/ssd1306.py';
import tbaiPy from '!!raw-loader!../../../firmware/micropython/tbai.py';
import bootPy from '!!raw-loader!../../../firmware/micropython/boot.py';
import makerBoardPy from '!!raw-loader!../../../firmware/micropython/lib/tinkerbit/board.py';
import s3BoardPy from '!!raw-loader!../../../firmware/micropython/firmware/boards/TINKERBIT_S3/tinkerbit/board.py';
/* eslint-enable import/no-unresolved */

import {oncePerBoard} from '../domain/boards';

/** Each board's jacks and pins; the rest of the library is the same everywhere. */
const BOARD_PY = {
    'maker-esp32': makerBoardPy,
    'tinkerbit-s3': s3BoardPy
};

const filesFor = board => [
    {path: '/lib/tinkerbit/__init__.py', text: tinkerbitInit},
    {path: '/lib/tinkerbit/board.py', text: BOARD_PY[board.id]},
    {path: '/lib/tinkerbit/cloud.py', text: tinkerbitCloud},
    {path: '/lib/tinkerbit/rc522.py', text: tinkerbitRc522},
    {path: '/lib/tinkerbit/max30102.py', text: tinkerbitMax30102},
    {path: '/lib/tinkerbit/ble.py', text: tinkerbitBle},
    {path: '/lib/ssd1306.py', text: ssd1306},
    // Edge AI (tbai) is not frozen into the firmware yet, so it is a file on every board.
    {path: '/lib/tbai.py', text: tbaiPy},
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

// The TinkerBit firmware has the library frozen in; only boot.py (relays off at power-up) and
// Edge AI (tbai.py, not frozen yet) are files.
const onFirmware = file => file.path === '/boot.py' || file.path === '/lib/tbai.py';

const stampOf = (prefix, list) => `${prefix}-${fnv1a(list.map(file => `${file.path}\n${file.text}`))}`;

/** A board's library: {files, stamp} for stock MicroPython, {firmwareFiles, firmwareStamp} on our firmware. */
const libraryFilesFor = oncePerBoard(board => {
    const files = filesFor(board);
    const firmwareFiles = files.filter(onFirmware);
    return {
        files,
        stamp: stampOf('studio', files),
        firmwareFiles,
        firmwareStamp: stampOf('fw', firmwareFiles)
    };
});

export default libraryFilesFor;
