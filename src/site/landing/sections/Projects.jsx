import PropTypes from 'prop-types';
import React, {useCallback} from 'react';

import {showBoard} from '../try/useTry';

// Ready-made projects of Studio, in its own words (test/unit/site/try.test.jsx compares them).
const PROJECTS = [
    {id: 'led-blink', name: 'LED Blink', text: 'Make the LED blink on and off', parts: ['led']},
    {id: 'button-lamp', name: 'Button Lamp', text: 'Press to light the LED', parts: ['btn', 'led']},
    {id: 'night-light', name: 'Night Light', text: 'The LED turns on when it gets dark', parts: ['ldr', 'led']},
    {id: 'parking-sensor', name: 'Parking Sensor', text: 'The LED lights up when something is close', parts: ['ultra', 'led']},
    {id: 'smart-dustbin', name: 'Smart Dustbin', text: 'The lid opens when your hand comes close', parts: ['ultra', 'servo']},
    {id: 'smart-garden', name: 'Smart Garden', text: 'Waters the plant when the soil gets dry', parts: ['soil', 'relay']}
];

const Card = ({board, id, name, onPlay, parts, text}) => {
    const play = useCallback(() => onPlay(id), [id, onPlay]);
    return (
        <li>
            <button
                className="tb-project"
                type="button"
                disabled={!board}
                onClick={play}
            >
                <span className="tb-project-parts">
                    {board ? parts.map(part => (
                        <img
                            key={part}
                            src={board.pictureOf(part)}
                            alt=""
                            width="104"
                            height="72"
                        />
                    )) : null}
                </span>
                <span className="tb-project-name">{name}</span>
                <span className="tb-project-text">{text}</span>
                <span className="tb-project-go">See it on the board <span aria-hidden="true">→</span></span>
            </button>
        </li>
    );
};

Card.propTypes = {
    board: PropTypes.object, // eslint-disable-line react/forbid-prop-types
    id: PropTypes.string.isRequired,
    name: PropTypes.string.isRequired,
    onPlay: PropTypes.func.isRequired,
    parts: PropTypes.arrayOf(PropTypes.string).isRequired,
    text: PropTypes.string.isRequired
};

const Projects = ({trying}) => {
    const {board, play} = trying;
    const show = useCallback(id => {
        play(id);
        showBoard();
    }, [play]);
    return (
        <section
            id="projects"
            className="tb-projects"
            aria-labelledby="projectsTitle"
        >
            <div className="tb-container tb-projects-inner">
                <div className="tb-section-title">
                    <p className="tb-eyebrow">PROJECTS TO TRY</p>
                    <h2
                        className="tb-h2"
                        id="projectsTitle"
                    >Pick one and see how it plugs in.</h2>
                </div>
                <ul className="tb-projects-list">
                    {PROJECTS.map(project => (
                        <Card
                            key={project.id}
                            board={board}
                            onPlay={show}
                            {...project}
                        />
                    ))}
                </ul>
            </div>
        </section>
    );
};

Projects.propTypes = {
    trying: PropTypes.shape({
        board: PropTypes.object, // eslint-disable-line react/forbid-prop-types
        play: PropTypes.func
    }).isRequired
};

export {PROJECTS, Projects as default};
