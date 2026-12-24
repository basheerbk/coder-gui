/** Prints what the AI is told about the kit, from Studio's own code. build.sh puts it in lib/wish/kit.txt. */
const path = require('node:path');

const {SRC} = require('../../../firmware/micropython/tools/require_studio.js');

const {kitText} = require(path.join(SRC, 'beginner-studio/domain/wish/kit.js'));
process.stdout.write(kitText());
