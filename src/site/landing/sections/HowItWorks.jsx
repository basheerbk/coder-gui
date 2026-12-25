import React from 'react';

import StepClick from '../illustrations/StepClick';
import StepCode from '../illustrations/StepCode';
import StepWatch from '../illustrations/StepWatch';
import StepCard from './StepCard.jsx';

const STEPS = [
    {
        number: '01',
        tag: 'SAY',
        art: StepCode,
        title: 'Say what you want',
        text: 'Type an idea and get a program made of blocks. Change any block, or start with an empty board.',
        footnote: 'RUNS IN THE BROWSER · NO INSTALLS'
    },
    {
        number: '02',
        tag: 'PLUG',
        art: StepClick,
        title: 'Plug in the parts',
        text: 'Studio shows which module goes into which jack. It clicks in, and that’s the wiring done.',
        footnote: 'NO SOLDERING · NO LOOSE WIRES'
    },
    {
        number: '03',
        tag: 'SEE',
        art: StepWatch,
        title: 'See it work',
        text: 'Send it over USB in a few seconds, and the board answers with light, sound and motion, right on the table.',
        footnote: 'LIGHT · SOUND · MOTION',
        highlight: true
    }
];

const HowItWorks = () => (
    <section
        id="how"
        className="tb-how grid-dark"
        aria-labelledby="howTitle"
    >
        <div className="tb-container tb-how-inner">
            <div className="tb-section-head">
                <div className="tb-section-title">
                    <p className="tb-eyebrow tb-eyebrow--gold">HOW IT WORKS · 03 STEPS</p>
                    <h2
                        className="tb-h2 tb-how-title"
                        id="howTitle"
                    >
                        Three moves. <span className="tb-text-gold">Something happens.</span>
                    </h2>
                </div>
            </div>
            <ol className="tb-steps">
                {STEPS.map(step => (
                    <StepCard
                        key={step.number}
                        {...step}
                    />
                ))}
            </ol>
        </div>
    </section>
);

export default HowItWorks;
