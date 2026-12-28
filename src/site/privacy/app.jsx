import React from 'react';

import {SiteFooter, SiteHeader} from '../landing/chrome.jsx';
import {SITE_CONFIG} from '../landing/site-config';
import {askAgain} from '../TrackingChoice.jsx';

import '../tokens.css';
import '../site.css';
import './privacy.css';

const email = SITE_CONFIG.contactEmail;

const App = () => (
    <React.Fragment>
        <a
            className="sr-only tb-skip"
            href="#main"
        >Skip to content</a>

        <SiteHeader onHome={false} />

        <main
            id="main"
            className="privacy grid-light"
        >
            <div className="tb-container privacy-body">
                <p className="tb-eyebrow">PRIVACY</p>
                <h1>Your privacy, in plain words</h1>
                <p className="privacy-lead">
                    In short: if you ask to hear when kits ship, we keep your email address. If you agree, we also look at how
                    you use this website so we can make it better. Ask us any time and we’ll delete your details.
                </p>
                <p className="privacy-updated">Last updated: 28 December 2026</p>

                <h2>Who this website is for</h2>
                <p>
                    This website and the coding app are for people of 18 and older: makers, teachers and college
                    students. We don’t knowingly collect details from children. If you think a child has given
                    us their email address, write to <a href={`mailto:${email}`}>{email}</a> and we’ll delete it.
                </p>

                <h2>Your email address</h2>
                <p>
                    When you sign up to be told when kits ship, we save your email address and the date you signed
                    up. We only use it to tell you about TinkerBit, like when kits are ready.
                </p>
                <p>
                    It’s stored on our own server in Mumbai, India. We keep it until kits
                    ship and we’ve sent you that note, then we delete it. You can also ask us to remove it sooner.
                </p>

                <h2 id="tracking">How we learn what’s working</h2>
                <p>
                    Only if you say yes, we use a free tool from Microsoft, called Clarity, to see how you use this
                    website: which parts you read, what you click, and where you get stuck. It uses cookies (small files your browser saves) to tell one visit from another. We only use
                    this to improve the website. You can read how Microsoft handles this in the{' '}
                    <a
                        href="https://privacy.microsoft.com/privacystatement"
                        rel="noopener noreferrer"
                        target="_blank"
                    >Microsoft Privacy Statement</a>.
                </p>
                <p>
                    You can change your mind at any time:{' '}
                    <button
                        className="privacy-link"
                        type="button"
                        onClick={askAgain}
                    >make your choice again</button>. If you say no, nothing else on the website changes.
                </p>

                <h2>Signing in to the TinkerBit coding app</h2>
                <p>
                    The coding app is in early access. If you sign in with your Google account,
                    Google shares your name, email address and profile picture with us so you stay signed in. These
                    are kept in your browser, and signing out clears them. If you agreed to Clarity, it can link your
                    visits to your Google account while you’re signed in, so we can help if something goes wrong.
                </p>

                <h2 id="projects">Your projects</h2>
                <p>
                    We save your projects in your account, so that you find them on any computer: the project’s name,
                    its parts and blocks, the numbers Edge AI learned from sensors, and which of your Cloud boards it
                    uses. Your WiFi name and password stay on your computer, and so does what the camera learned.
                </p>
                <p>
                    They are on our own server in Mumbai, India, under a code made from your Google account number. We
                    don’t look at them unless you ask us for help. When you delete a project under “My projects”, it’s
                    removed from our server straight away; we only keep its number for a while, so your other computers
                    delete it too. A copy also stays in the browser of each computer you use, until you delete the
                    project or tick “This is a shared computer” when you sign out.
                </p>

                <h2>TinkerBit Cloud (connecting boards to WiFi)</h2>
                <p>
                    Cloud is in a small pilot. When you connect a board, we keep under your account: the board’s name,
                    the readings it sends (for example temperature or distance), when it was last online, its WiFi
                    signal strength, the switch and slider settings you choose, your dashboards, alert rules and
                    alerts.
                </p>
                <p>
                    Readings are kept in full detail for 2 days, as minute averages for 30 days and as hourly averages
                    for a year. Each board keeps its last 100 alerts. The WiFi password you type goes into your board
                    only; it never reaches our servers. Your browser can remember it on that computer if you tick
                    “remember”. Cloud runs on our own server in Mumbai, India.
                </p>
                <p>
                    On the Cloud “Data” page you can download everything we hold or delete it all at once, which
                    removes it straight away. Deleting a single board hides it at once and erases its data within
                    7 days. Copies in our server backups disappear as those backups are replaced.
                </p>

                <h2>The AI in Studio</h2>
                <p>
                    The coding app has an AI, only for people of 18 and older. When you use it, what you type,
                    your last few messages to it and your block project go to Google Gemini, which writes the answer. We
                    don’t send your name, your email address or your WiFi details, so please don’t type them either.
                    Google may use what it gets to improve its products, and people at Google may read it. See{' '}
                    <a
                        href="https://aistudio.google.com/docs/terms"
                        rel="noopener noreferrer"
                        target="_blank"
                    >Google’s terms for Gemini</a>.
                </p>
                <p>
                    We keep the date you told us you are 18 or older, with your Google account number. We count your
                    questions for a day, and we don’t keep what you ask. You can build projects without the AI.
                </p>

                <h2>The camera in Studio</h2>
                <p>
                    Edge AI can use your camera. It starts only when you turn it on. Your computer looks for things in
                    each picture, such as a hand, a colour or a word, and forgets the picture at once: no picture is
                    saved or sent to us or anyone else. It does not work out who someone is. When you teach it
                    something, the picture becomes numbers that stay on that computer: they don’t go to your account either.
                    They cannot be turned back into the picture.
                </p>

                <h2>Keeping the website running</h2>
                <p>
                    Our server runs at Amazon Web Services in Mumbai. Like every website, it sees basic details about your connection, such as
                    your internet address, so it can show you pages and keep the website safe. To stop spam sign-ups,
                    we also count sign-up attempts from each connection and clear that count within an hour.
                </p>

                <h2>Questions, or want your details deleted?</h2>
                <p>
                    Email <a href={`mailto:${email}?subject=Privacy%20request`}>{email}</a> from the address you signed
                    up with and tell us what you’d like: a copy of what we have, a correction, or deletion. We’ll
                    let you know once it’s done.
                </p>

                <p className="privacy-back">
                    <a
                        className="tb-btn"
                        href="/"
                    >Back to home</a>
                </p>
            </div>
        </main>

        <SiteFooter onHome={false} />
    </React.Fragment>
);

export default App;
