import React from 'react';

import {SITE_CONFIG, isFilled} from '../landing/site-config';
import TextPage from './TextPage.jsx';

const {shipDate, shop} = SITE_CONFIG;

const GROUPS = [
    {
        title: 'Buying a kit',
        questions: [
            ['Can I buy a kit now?', <React.Fragment key="a">
                Not yet. {isFilled(shipDate) ? `The first kits ship in ${shipDate}. ` : ''}
                <a href="/#notify">Leave your email address</a> and we’ll tell you when kits are ready.
            </React.Fragment>],
            ['What does it cost?', isFilled(shop.price) ? `The kit costs ${shop.price}.` :
                'We’ll publish the price and the exact contents of the box before orders open.'],
            ['Who is it for?',
                'People of 18 and older who want to build with electronics: makers, teachers and college students. ' +
                'You don’t need any experience.'],
            ['Do you work with makerspaces and colleges?', <React.Fragment key="a">
                Yes. <a href="/contact">Write to us</a> and tell us how many people you’d like to equip.
            </React.Fragment>]
        ]
    },
    {
        title: 'The kit',
        questions: [
            ['Do I need to solder or know about wiring?',
                'No. Every module plugs into the board with a cable, and Studio shows you which jack to use.'],
            ['Is it safe?',
                'The board runs on low voltage from USB. Never connect mains power, such as 230 V, to the board or to ' +
                'a module, and keep them dry.'],
            ['Can I control it from my phone?',
                'Yes, with TinkerBit Cloud. Your board joins your WiFi, and you see readings and use switches on your ' +
                'phone. It needs a 2.4 GHz network; the board can’t use 5 GHz. Cloud is still in a small pilot.'],
            ['What can the AI on the board learn?',
                'Movements and patterns in sensor readings that you teach it yourself. It can’t recognise sounds or ' +
                'speech yet. This part is new, so expect changes.']
        ]
    },
    {
        title: 'Studio, the coding app',
        questions: [
            ['Which computer do I need?',
                'One with a current version of Chrome or Edge. Firefox and Safari can’t talk to the board, and phones ' +
                'and tablets can’t either.'],
            ['Do I have to install anything?',
                'No. Studio opens in the browser. The first time, it puts the TinkerBit software on your board, which ' +
                'takes about a minute.'],
            ['Do I need internet?',
                'To open Studio, yes. Your program is saved on the board, so it runs without internet and without the ' +
                'computer. Only projects that use TinkerBit Cloud need WiFi.'],
            ['Do I have to write code?',
                'No, you stack blocks. If you’re curious, “Show code” shows the same program in MicroPython. You can’t ' +
                'type your own code in Studio yet.'],
            ['Where are my projects saved?',
                'In your account, and in the browser on the computer you used. Sign in on another computer and they are ' +
                'there. Only what the camera learned stays behind, so show it again there. You can also save a project ' +
                'to a file: open “My projects”.'],
            ['Why do I sign in with Google?', <React.Fragment key="a">
                So that your boards in TinkerBit Cloud belong to you and nobody else. <a href="/privacy">Privacy</a>{' '}
                explains what we keep.
            </React.Fragment>]
        ]
    }
];

const Faq = () => (
    <TextPage
        eyebrow="FAQ"
        title="Questions and answers"
        lead="Click a question to see the answer."
    >
        {GROUPS.map(({questions, title}) => (
            <React.Fragment key={title}>
                <h2>{title}</h2>
                {questions.map(([question, answer]) => (
                    <details
                        className="info-question"
                        key={question}
                    >
                        <summary>{question}</summary>
                        <p>{answer}</p>
                    </details>
                ))}
            </React.Fragment>
        ))}
        <h2>Didn’t find your question?</h2>
        <p>
            See <a href="/start">Getting started</a> if your board doesn’t work, or <a href="/contact">write to us</a>.
        </p>
    </TextPage>
);

export {GROUPS, Faq as default};
