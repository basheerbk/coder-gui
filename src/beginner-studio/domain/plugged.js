// The jacks of the program that was sent last, as "led-D1,ldr-D2": what is plugged into the real board now.
const KEY = 'tb-plugged';

/** @returns {?string} null when this browser never sent a program. */
const readPlugged = () => {
    try {
        return window.localStorage.getItem(KEY);
    } catch (err) {
        return null;
    }
};

const keepPlugged = wiring => {
    try {
        window.localStorage.setItem(KEY, wiring);
    } catch (err) {
        // Without storage the list shows once more after a reload.
    }
};

/** @param {Array<{moduleId: string, jack: string}>} wires what guide.js's cables() gives */
const wiringOf = wires => wires.map(w => `${w.moduleId}-${w.jack}`).sort()
    .join();

export {keepPlugged, readPlugged, wiringOf};
