import React from 'react';

import {SITE_CONFIG, isFilled, isRealUrl} from '../landing/site-config';
import {showDrafts} from './pages';
import TextPage, {Fill} from './TextPage.jsx';

const {business, contactEmail, social} = SITE_CONFIG;

// On the live website a row with an open space is left out.
const OWN_ROWS = [
    {name: 'Phone', label: 'phone number', value: business.phone},
    {name: 'WhatsApp', label: 'WhatsApp number', value: business.whatsapp},
    {name: 'Business', label: 'business name', value: business.name},
    {name: 'Address', label: 'full address', value: business.address},
    {name: 'Complaints', label: 'name of the person who handles complaints', value: business.complaints}
];

const Contact = () => (
    <TextPage
        eyebrow="CONTACT"
        title="Talk to us"
        lead="Questions about kits, makerspaces or your board? We read every message."
    >
        <dl className="info-facts">
            <div>
                <dt>Email</dt>
                <dd><a href={`mailto:${contactEmail}`}>{contactEmail}</a></dd>
            </div>
            {OWN_ROWS.filter(row => showDrafts() || isFilled(row.value)).map(({label, name, value}) => (
                <div key={name}>
                    <dt>{name}</dt>
                    <dd>
                        <Fill
                            label={label}
                            value={value}
                        />
                    </dd>
                </div>
            ))}
            <div>
                <dt>Social media</dt>
                <dd>
                    {social.filter(item => isRealUrl(item.url)).map((item, index) => (
                        <React.Fragment key={item.label}>
                            {index ? ', ' : ''}
                            <a
                                href={item.url}
                                rel="noopener noreferrer"
                                target="_blank"
                            >{item.label}</a>
                        </React.Fragment>
                    ))}
                </dd>
            </div>
        </dl>

        <h2>Help with your board</h2>
        <p>
            Look at <a href="/start">Getting started</a> first; it solves most problems. If it doesn’t, tell us:
        </p>
        <ul>
            <li>what you wanted to do and what happened instead</li>
            <li>which modules are plugged in, and into which jacks</li>
            <li>the message Studio shows. A screenshot is best.</li>
        </ul>
        <p>Please never send us your WiFi password or any other password.</p>

        <h2>Makerspaces and colleges</h2>
        <p>
            Tell us what you’d like to teach and for how many people.{' '}
            <a href={`mailto:${contactEmail}?subject=Makerspace%20programs`}>Write to us about programs</a>.
        </p>

        <h2>Your details</h2>
        <p>
            Would you like to see, correct or delete what we have about you? <a href="/privacy">Privacy</a> tells you
            how.
        </p>
    </TextPage>
);

export default Contact;
