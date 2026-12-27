import PropTypes from 'prop-types';
import React, {useCallback, useEffect, useState} from 'react';

import {ideaFromLink, ideaLink, keepIdea} from '../../../lib/home-idea';
import SendLink from '../../../lib/SendLink.jsx';
import BoardIso from '../illustrations/BoardIso';
import {FIRST, showBoard} from '../try/useTry';

const IDEAS = [FIRST, 'Blink when something is close', 'Open the lid when I press the button'];

const Idea = ({disabled, onPick, text}) => {
    const pick = useCallback(() => onPick(text), [onPick, text]);
    return (
        <button
            className="tb-try-idea"
            type="button"
            disabled={disabled}
            onClick={pick}
        >{text}</button>
    );
};

Idea.propTypes = {
    disabled: PropTypes.bool,
    onPick: PropTypes.func.isRequired,
    text: PropTypes.string.isRequired
};

const Close = ({id, name, onPick}) => {
    const pick = useCallback(() => onPick(id), [id, onPick]);
    return (
        <button
            className="tb-try-idea"
            type="button"
            onClick={pick}
        >{name}</button>
    );
};

Close.propTypes = {
    id: PropTypes.string.isRequired,
    name: PropTypes.string.isRequired,
    onPick: PropTypes.func.isRequired
};

/** What the board does with the idea, what goes where, and the way into Studio. */
const Result = ({made}) => {
    const keep = useCallback(() => keepIdea(Object.assign({name: made.name}, made.idea)), [made]);
    return (
        <figcaption
            className="tb-try-result"
            aria-live="polite"
        >
            <p className="tb-try-says">{made.says}</p>
            <ul className="tb-try-plugs">
                {made.plugs.map(({id, jack, name, picture}) => (
                    <li key={id}>
                        {picture ? (
                            <img
                                src={picture}
                                alt=""
                                width="44"
                                height="32"
                            />
                        ) : null}
                        <span>{name}</span>
                        <b>{jack}</b>
                    </li>
                ))}
            </ul>
            <a
                className="tb-btn tb-try-open"
                href="/beginner"
                onClick={keep}
            >Open it in Studio</a>
            <div className="tb-try-send">
                <SendLink
                    key={made.idea.wish || made.name}
                    className="tb-btn"
                    title={made.idea.wish || made.name}
                    url={ideaLink(made.idea)}
                />
            </div>
            <p className="tb-try-note">Studio is free. It needs a computer with Chrome or Edge.</p>
        </figcaption>
    );
};

Result.propTypes = {
    made: PropTypes.shape({
        idea: PropTypes.object, // eslint-disable-line react/forbid-prop-types
        name: PropTypes.string,
        plugs: PropTypes.arrayOf(PropTypes.object), // eslint-disable-line react/forbid-prop-types
        says: PropTypes.string
    }).isRequired
};

const Hero = ({trying}) => {
    const {board, build, close, made, no, play} = trying;
    const [text, setText] = useState('');
    useEffect(() => {
        const idea = ideaFromLink();
        if (idea && idea.wish) {
            setText(idea.wish);
        }
    }, []);
    const type = useCallback(event => setText(event.target.value), []);
    const submit = useCallback(event => {
        event.preventDefault();
        build(text || FIRST);
        showBoard();
    }, [build, text]);
    const pickIdea = useCallback(idea => {
        setText(idea);
        build(idea);
        showBoard();
    }, [build]);
    const Board = board && board.BoardPicture;
    return (
        <section
            id="top"
            className="tb-hero grid-light"
            aria-labelledby="heroTitle"
        >
            <div className="tb-container tb-hero-inner">
                <div className="tb-hero-copy">
                    <h1
                        className="tb-hero-title"
                        id="heroTitle"
                    >
                        <span>Say it.</span> <span>Plug it in.</span> <span className="tb-text-purple">See it work.</span>
                    </h1>
                    <p className="tb-hero-lead">
                        Type an idea. TinkerBit picks the parts, shows where they go and builds the program from blocks.
                    </p>
                    <form
                        className="tb-try-form"
                        onSubmit={submit}
                    >
                        <label htmlFor="tryIdea">What do you want to make?</label>
                        <div className="tb-try-row">
                            <input
                                id="tryIdea"
                                value={text}
                                maxLength="200"
                                autoComplete="off"
                                placeholder={FIRST}
                                onChange={type}
                            />
                            <button
                                className="tb-btn"
                                type="submit"
                                disabled={!board}
                            >Build it</button>
                        </div>
                    </form>
                    <div role="status">
                        {no ? <p className="tb-try-no">{no}</p> : null}
                    </div>
                    <div className="tb-try-ideas">
                        <span>{close.length ? 'These come close:' : 'Or try:'}</span>
                        {close.length ? close.map(project => (
                            <Close
                                key={project.id}
                                onPick={play}
                                {...project}
                            />
                        )) : IDEAS.map(idea => (
                            <Idea
                                key={idea}
                                disabled={!board}
                                onPick={pickIdea}
                                text={idea}
                            />
                        ))}
                    </div>
                </div>
                <figure
                    className="tb-try"
                    id="try"
                >
                    <div className="tb-try-stage">
                        {Board && made ? (
                            <Board
                                key={made.connections.map(c => c.id).join()}
                                connections={made.connections}
                                label={`The TinkerBit board with ${made.plugs.map(p => `the ${p.name} in ${p.jack}`).join(' and ')}`}
                            />
                        ) : <BoardIso />}
                    </div>
                    {made ? <Result made={made} /> : <figcaption className="tb-try-result" />}
                </figure>
            </div>
        </section>
    );
};

Hero.propTypes = {
    trying: PropTypes.shape({
        board: PropTypes.object, // eslint-disable-line react/forbid-prop-types
        build: PropTypes.func,
        close: PropTypes.arrayOf(PropTypes.object), // eslint-disable-line react/forbid-prop-types
        made: PropTypes.object, // eslint-disable-line react/forbid-prop-types
        no: PropTypes.string,
        play: PropTypes.func
    }).isRequired
};

export {IDEAS, Hero as default};
