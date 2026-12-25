import {projectFrom} from './answer';
import {answerFromWords} from './words';

/** The project for a wish that Studio understands without an AI, or null. The home page uses this too. */
const buildFromWords = wish => {
    const answer = answerFromWords(wish);
    const made = answer ? projectFrom(answer) : null;
    return made && !made.problems ? made : null;
};

export {buildFromWords as default};
