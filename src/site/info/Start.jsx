import React from 'react';

import TextPage from './TextPage.jsx';

const STEPS = [
    {
        title: 'Plug in the LED',
        text: 'Take the LED module and plug its cable into the jack marked D1 on the board. It clicks when it is in.'
    },
    {
        title: 'Open Studio',
        text: <React.Fragment>
            Go to <a href="/beginner">tinkerbit.io/beginner</a> in Chrome or Edge and sign in with Google. Choose the
            ready-made project <b>LED Blink</b>.
        </React.Fragment>
    },
    {
        title: 'Connect the board',
        text: <React.Fragment>
            Plug the board into your computer with the USB cable. In Studio, click <b>Connect board</b> at the top
            right and pick your board in the list.
        </React.Fragment>
    },
    {
        title: 'Update the board, the first time only',
        text: <React.Fragment>
            If Studio says that the board needs MicroPython, open the menu at the top right and choose <b>Update
            board</b>. It takes about a minute.
        </React.Fragment>
    },
    {
        title: 'Send your program',
        text: <React.Fragment>
            Click the same button again. It now says <b>Upload</b>. After a few seconds the LED blinks. The program stays on the board, so it also runs
            without the computer.
        </React.Fragment>
    }
];

const Start = () => (
    <TextPage
        eyebrow="GETTING STARTED"
        title="Your first project"
        lead="From the box to a blinking LED. You don’t need to know anything about electronics or code."
    >
        <h2>What you need</h2>
        <ul>
            <li>The TinkerBit main board and the LED module with its cable</li>
            <li>A USB cable that also carries data. Some charging cables don’t.</li>
            <li>A computer with Chrome or Edge. Phones and tablets can’t talk to the board.</li>
            <li>A Google account to sign in to Studio</li>
        </ul>

        <h2>Five steps</h2>
        <ol className="info-steps">
            {STEPS.map(({text, title}, index) => (
                <li
                    className="info-step"
                    key={title}
                >
                    <span
                        className="info-step-number"
                        aria-hidden="true"
                    >{index + 1}</span>
                    <div>
                        <h3>{title}</h3>
                        <p>{text}</p>
                    </div>
                </li>
            ))}
        </ol>

        <h2>If something doesn’t work</h2>
        <ul>
            <li><b>The board isn’t in the list:</b> try another USB cable or another USB port.</li>
            <li>
                <b>Studio says the board is busy:</b> close other programs and tabs that use it, such as a second Studio
                tab or the Arduino IDE.
            </li>
            <li>
                <b>Nothing happens after sending:</b> press RESET on the board once. Then check that the module is in
                the jack that Studio shows.
            </li>
            <li>
                <b>Update board doesn’t finish:</b> hold BOOT on the board, press RESET once, let go of BOOT and try
                again.
            </li>
        </ul>
        <p>Still stuck? <a href="/contact">Write to us</a>. We’re happy to help.</p>

        <h2>What to try next</h2>
        <ul>
            <li><b>Button Lamp:</b> press a button to light the LED.</li>
            <li><b>Phone Lamp:</b> switch the LED on from your phone. Your board joins your WiFi for this.</li>
        </ul>
        <p className="privacy-back">
            <a
                className="tb-btn"
                href="/beginner"
            >Open Studio</a>
        </p>
    </TextPage>
);

export {STEPS, Start as default};
