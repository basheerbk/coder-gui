import {useCallback, useEffect, useRef, useState} from 'react';

import {ideaFromLink} from '../../../lib/home-idea';
import log from '../../../lib/log';

const FIRST = 'Turn on a light when it gets dark';
const NO_BOARD = 'The board didn’t load. Check your internet and reload the page.';

/** What the board shows first: the idea in the link that opened this page, or the first example. */
const firstOn = board => {
    const idea = ideaFromLink();
    if (idea && idea.template) {
        return board.fromTemplate(idea.template);
    }
    const answer = board.fromWish(idea ? idea.wish : FIRST);
    return answer.made ? answer : board.fromWish(FIRST);
};

/** On a phone the board is below the box, and the project cards are far below both. */
const showBoard = () => {
    const stage = document.getElementById('try');
    const top = stage ? stage.getBoundingClientRect().top : 0;
    if (stage && stage.scrollIntoView && (top < 0 || top > window.innerHeight * 0.5)) {
        stage.scrollIntoView({behavior: 'smooth', block: 'start'});
    }
};

/**
 * The idea on the home page's board, shared by the box at the top and the project cards. The board itself
 * comes in after the page (board.jsx).
 * @returns {{board, made, no, close, build, play}} board: null until it is loaded
 */
const useTry = () => {
    const [board, setBoard] = useState(null);
    const [answer, setAnswer] = useState({made: null, no: '', close: []});
    const alive = useRef(true);

    useEffect(() => {
        import(/* webpackChunkName: "try-board" */ './board.jsx').then(loaded => {
            if (alive.current) {
                setBoard(loaded);
                setAnswer(now => (now.made || now.no ? now : Object.assign({no: '', close: []}, firstOn(loaded))));
            }
        })
            .catch(err => {
                log.warn('The board did not load', err);
                if (alive.current) {
                    setAnswer({made: null, no: NO_BOARD, close: []});
                }
            });
        return () => {
            alive.current = false;
        };
    }, []);

    const build = useCallback(text => {
        if (!board || !text.trim()) {
            return;
        }
        const {close, made} = board.fromWish(text.trim());
        setAnswer(now => (made ? {made, no: '', close: []} : {
            made: now.made,
            no: 'I don’t know how to build that yet. Say what should happen, and when.',
            close
        }));
    }, [board]);

    const play = useCallback(id => {
        if (board) {
            setAnswer(Object.assign({no: '', close: []}, board.fromTemplate(id)));
        }
    }, [board]);

    return Object.assign({board, build, play}, answer);
};

export {FIRST, showBoard, useTry as default};
