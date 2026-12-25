import React, {useCallback, useEffect, useState} from 'react';

import {readTrackingChoice, saveTrackingChoice} from '../lib/tracking-choice';

import './tracking-choice.css';

const OPEN_EVENT = 'tb-tracking-open';

/** Shows the question again, from the footer or the Privacy page. */
const askAgain = () => {
    const event = document.createEvent('Event');
    event.initEvent(OPEN_EVENT, false, false);
    window.dispatchEvent(event);
};

const TrackingChoice = () => {
    // Decided after the first drawing: the page from the server cannot know this visitor's choice.
    const [open, setOpen] = useState(false);

    useEffect(() => {
        if (!readTrackingChoice()) {
            setOpen(true);
        }
        const show = () => setOpen(true);
        window.addEventListener(OPEN_EVENT, show);
        return () => window.removeEventListener(OPEN_EVENT, show);
    }, []);

    const choose = useCallback(choice => {
        const before = readTrackingChoice();
        saveTrackingChoice(choice);
        setOpen(false);
        if (before === 'yes' && choice === 'no') {
            // Clarity is running on this page already; only a fresh page stops it.
            window.location.reload();
        }
    }, []);
    const agree = useCallback(() => choose('yes'), [choose]);
    const refuse = useCallback(() => choose('no'), [choose]);

    if (!open) {
        return null;
    }
    return (
        <section
            className="tracking-choice"
            aria-label="Your choice about tracking"
        >
            <p>
                <b>May we see how you use this website?</b> Microsoft Clarity would show us clicks and scrolling, so we
                can improve it. It uses cookies. <a href="/privacy#tracking">Read more</a>
            </p>
            <div className="tracking-choice-buttons">
                <button
                    type="button"
                    onClick={refuse}
                >No, thanks</button>
                <button
                    type="button"
                    onClick={agree}
                >Yes, that’s fine</button>
            </div>
        </section>
    );
};

export {askAgain, TrackingChoice as default};
