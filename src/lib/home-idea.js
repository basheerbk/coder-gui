// An idea from the home page on its way into Studio. Between the two is the sign-in, so it waits in the browser.
const KEY = 'tb-home-idea';
const KEEP_MS = 60 * 60 * 1000;
const LONGEST = 200;

let opened = null;

/** @param {{wish: string}|{template: string}} idea typed words, or a ready-made project's id; name: what it is called. */
const keepIdea = idea => {
    try {
        window.localStorage.setItem(KEY, JSON.stringify(Object.assign({at: Date.now()}, idea)));
    } catch (err) {
        // Without storage Studio simply opens as usual.
    }
};

/** @returns {?object} the idea that waits, and leaves it there; null when there is none or it is old. */
const peekIdea = () => {
    try {
        const idea = JSON.parse(window.localStorage.getItem(KEY));
        const age = idea ? Date.now() - idea.at : -1;
        return age >= 0 && age < KEEP_MS ? idea : null;
    } catch (err) {
        return null;
    }
};

/** @returns {?object} the idea, once. */
const takeIdea = () => {
    const idea = peekIdea();
    try {
        window.localStorage.removeItem(KEY);
    } catch (err) {
        // Nothing was kept.
    }
    opened = idea;
    return idea;
};

/** @returns {?object} the idea this Studio was opened with. */
const openedIdea = () => opened;

/**
 * A link that opens the idea on the home page of another computer. It is behind the #, which browsers do not send
 * to the server: what somebody typed stays out of its log.
 */
const ideaLink = idea => {
    const {origin} = window.location;
    if (idea && idea.wish) {
        return `${origin}/#idea=${encodeURIComponent(idea.wish)}`;
    }
    return idea && idea.template ? `${origin}/#project=${encodeURIComponent(idea.template)}` : `${origin}/beginner`;
};

/** @returns {?{wish: string}|{template: string}} the idea in the address of this page. */
const ideaFromLink = () => {
    const [, kind, value] = (/^#(idea|project)=(.+)$/).exec(window.location.hash) || [];
    try {
        const text = value ? decodeURIComponent(value).slice(0, LONGEST) : '';
        return text ? {[kind === 'idea' ? 'wish' : 'template']: text} : null;
    } catch (err) {
        return null;
    }
};

export {ideaFromLink, ideaLink, keepIdea, openedIdea, peekIdea, takeIdea};
