// Whether the visitor lets Microsoft Clarity watch how the website is used. Nothing starts before a "yes".
const KEY = 'tb-tracking-choice';
const CLARITY_COOKIES = ['_clck', '_clsk'];

const waiting = [];
let memory = null; // for browsers that keep no storage

/** @returns {string|null} 'yes', 'no', or null when the visitor was not asked yet. */
const readTrackingChoice = () => {
    try {
        const saved = window.localStorage.getItem(KEY);
        if (saved === 'yes' || saved === 'no') {
            return saved;
        }
    } catch (err) {
        // Storage is switched off: the choice counts for this page only.
    }
    return memory;
};

const forgetTrackingCookies = () => {
    const host = window.location.hostname;
    const domains = ['', `; domain=${host}`, `; domain=.${host.replace(/^www\./, '')}`];
    CLARITY_COOKIES.forEach(name => domains.forEach(domain => {
        document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/${domain}`;
    }));
};

const saveTrackingChoice = choice => {
    memory = choice;
    try {
        window.localStorage.setItem(KEY, choice);
    } catch (err) {
        // See above.
    }
    if (choice === 'yes') {
        waiting.splice(0).forEach(start => start());
    } else {
        forgetTrackingCookies();
    }
};

/**
 * Runs start now if the visitor agreed, or as soon as they do on this page.
 * @param {function} start starts the tracking.
 */
const whenTrackingAllowed = start => {
    const choice = readTrackingChoice();
    if (choice === 'yes') {
        start();
        return;
    }
    if (choice === 'no') {
        forgetTrackingCookies();
    }
    waiting.push(start);
};

export {readTrackingChoice, saveTrackingChoice, whenTrackingAllowed};
