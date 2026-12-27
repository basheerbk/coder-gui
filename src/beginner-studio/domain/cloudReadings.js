import {thingKeys} from './ai/aiKinds';
import {usesAi} from './ai/aiPython';
import {CLOUD_SLIDERS, CLOUD_SWITCHES} from './cloud';
import {moduleById} from './modules';
import {copyVar, partValues} from './partCopies';
import {readConnectionIds, varsUsedBy, walkBlocks} from './sensorReads';

/** What a program sends to TinkerBit Cloud, and the dashboard controls it listens to. */

/** The Cloud service drops a message with more readings than this. */
const MAX_READINGS = 24;

/**
 * Readings the board sends: variables of wired input parts that the program actually reads
 * (a never-read variable would just report 0 forever), and 1 or 0 for each thing the AI knows
 * when the program asks it. Text is not sent.
 * @param {Array} connections wired parts
 * @param {Array} program block tree
 * @param {object} [ai] project AI, only when the program asks it
 * @returns {Array<{key: string, valid: string, thing: number}>} valid is a Python condition for
 *   sending it, or null for always; thing is which of the AI's things it stands for (1, 2, …),
 *   0 for a sensor
 */
const telemetryReadings = (connections, program, ai) => {
    const readConns = readConnectionIds(connections, program);
    const out = [];
    const seen = {};
    const add = (key, valid, thing) => {
        if (!seen[key] && out.length < MAX_READINGS) {
            seen[key] = true;
            out.push({key, valid, thing});
        }
    };
    (connections || []).forEach(c => {
        const mod = moduleById(c.moduleId);
        if (!mod || mod.dir !== 'in' || !readConns[c.id]) {
            return;
        }
        const numbers = partValues(c).filter(v => v.type !== 'String');
        numbers.forEach(v => {
            let valid = null;
            if (mod.id === 'ultra') {
                // -1 means "no echo" for the ultrasonic sensor.
                valid = `${v.name} >= 0`;
            } else if (mod.id === 'mpu6050') {
                // A missing motion sensor reports shake -1.
                valid = `${copyVar('shakeLevel', c)} >= 0`;
            }
            add(v.name, valid, 0);
        });
    });
    if (ai && usesAi(program, ai)) {
        thingKeys(ai.things || []).forEach((key, i) => add(key, null, i + 1));
    }
    return out;
};

// Dashboard control keys (switch1, slider2, …) that the program listens to, in an If or to follow one.
const usedCloudControls = program => {
    const byVar = {};
    CLOUD_SWITCHES.concat(CLOUD_SLIDERS).forEach(c => {
        byVar[c.id] = c.key;
    });
    const used = [];
    walkBlocks(program, block => {
        varsUsedBy(block).concat((block.params || {}).sensor).map(name => byVar[name]).filter(Boolean).forEach(key => {
            if (used.indexOf(key) < 0) {
                used.push(key);
            }
        });
    });
    return used.sort();
};

export {telemetryReadings, usedCloudControls};
