/*
 * The boards Studio knows. A board's file holds everything that is different about it, so the
 * rest of Studio never names a jack, a GPIO or a chip:
 *
 *   id, name       id is saved with each project and is ID in the board's board.py
 *   looks          how to recognise it, for choosing a board
 *   ports          the jacks: {id, label, kind, signal, pin, pins, ...}
 *                    label    the name printed on the board, shown on screen
 *                    library  its name in the tinkerbit library, when that is not the label
 *                    takes    sorts of part that fit (neededKind in ports.js)
 *                    about    what the jack is for
 *                    refuses  why an on/off part does not go here
 *                    hub, side  its id on the drawing and the board edge the plug enters from;
 *                               hub is null for the board's own parts (kind onboard)
 *   aliases        jack ids old projects used → today's
 *   conflicts      jacks that cannot be used together, because they share a wire
 *   cloudOff       jacks WiFi switches off while Cloud is on, and the words for them
 *   parts          ids of the parts that work with this board (modules.js)
 *   builtIn        parts of that list that are on the board itself: part id → port id
 *   notes          extra words after a part's description
 *   prefer         the jacks Studio tries when it wires a part itself, best first: by part id,
 *                  else by sort of part
 *   goesInto       where each sort of part goes, as a sentence
 *   chip           name (as esptool says it), id (esp_image_header_t.chip_id) and machine, what
 *                  MicroPython's sys.implementation._machine ends with
 *   usbVendorId    the chip's own USB; null when the board has a USB-serial chip of any make
 *   firmware       the .bin Update board installs, and its flash address
 *   arduinoDevice  the compile server's device id; null when the board only runs MicroPython
 *   drawing        size, scale, jacks, spots (the board's own parts, by port id), traces, leds and
 *                  scene for the build view; null when Studio cannot draw the board yet, so no
 *                  project can use it. The artwork is in assets/hub, by board id
 */
import makerEsp32 from './makerEsp32';
import tinkerbitS3 from './tinkerbitS3';

const BOARDS = [makerEsp32, tinkerbitS3];

/** The board of every project saved before Studio knew more than one. */
const DEFAULT_BOARD = makerEsp32;

let active = DEFAULT_BOARD;

const boardById = id => BOARDS.find(board => board.id === id) || null;

/**
 * The open project's board. StudioProvider sets it before anything below it draws, so jacks,
 * hints, projects and generated code all follow the project.
 * @returns {object} a board
 */
const activeBoard = () => active;

const setActiveBoard = id => {
    active = boardById(id) || DEFAULT_BOARD;
};

/**
 * @param {string} id a board id, for example from a saved project
 * @returns {boolean} whether Studio can open a project for this board
 */
const canOpenBoard = id => {
    const board = boardById(id);
    return Boolean(board && board.drawing);
};

/**
 * The board that a USB port looks like, before it has answered anything.
 * @param {number} [vendorId] the port's USB vendor id
 * @returns {object|null} a board, or null for a port that is not on USB
 */
const boardByUsb = vendorId => {
    if (typeof vendorId !== 'number') {
        return null;
    }
    // Only a chip with its own USB has an id of its own; every other board has some USB-serial chip.
    return BOARDS.find(board => board.usbVendorId === vendorId) || BOARDS.find(board => board.usbVendorId === null);
};

/**
 * Works something out once for each board.
 * @param {Function} make takes a board
 * @returns {Function} takes a board (default: the active one) and returns what make returned for it
 */
const oncePerBoard = make => {
    const made = {};
    return (board = activeBoard()) => {
        if (!made[board.id]) {
            made[board.id] = make(board);
        }
        return made[board.id];
    };
};

export {
    BOARDS,
    DEFAULT_BOARD,
    activeBoard,
    boardById,
    boardByUsb,
    canOpenBoard,
    oncePerBoard,
    setActiveBoard
};
