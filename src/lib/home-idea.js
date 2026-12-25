// An idea from the home page on its way into Studio. Between the two is the sign-in, so it waits in the browser.
const KEY = 'tb-home-idea';
const KEEP_MS = 60 * 60 * 1000;

/** @param {{wish: string}|{template: string}} idea typed words, or a ready-made project's id. */
const keepIdea = idea => {
    try {
        window.localStorage.setItem(KEY, JSON.stringify(Object.assign({at: Date.now()}, idea)));
    } catch (err) {
        // Without storage Studio simply opens as usual.
    }
};

/** @returns {?object} the idea, once; null when there is none or it is old. */
const takeIdea = () => {
    try {
        const idea = JSON.parse(window.localStorage.getItem(KEY));
        window.localStorage.removeItem(KEY);
        const age = idea ? Date.now() - idea.at : -1;
        return age >= 0 && age < KEEP_MS ? idea : null;
    } catch (err) {
        return null;
    }
};

export {keepIdea, takeIdea};
