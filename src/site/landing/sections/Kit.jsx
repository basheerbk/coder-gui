import React from 'react';

import {showDrafts} from '../../info/pages';
import WaitlistForm from '../WaitlistForm.jsx';
import {SITE_CONFIG, isFilled, kitsShip} from '../site-config';

const {kitPhotos, shop} = SITE_CONFIG;

const SPECS = [
    {
        term: 'IN THE BOX',
        detail: 'Main board, a starter set of plug-in modules (lights, sound, sensors), USB cable and a ' +
            'quick-start card.'
    },
    {term: 'SOFTWARE', detail: 'TinkerBit Studio, in the browser. Nothing to install.'},
    {term: 'POWER', detail: 'Low voltage from USB. No mains wiring on the modules.'},
    {term: 'AGES', detail: '18 and older. Made for makers, teachers and college students.'}
];

const SPACES = ['Photo: the whole kit', 'Photo: a module plugged in', 'Video: 30 seconds, from idea to blinking LED'];

/** Your own photos, or marked spaces for them. The live website shows neither spaces nor an empty row. */
const Photos = () => {
    if (kitPhotos.length) {
        return (
            <ul className="tb-kit-photos">
                {kitPhotos.map(({alt, src}) => (
                    <li key={src}>
                        <img
                            src={src}
                            alt={alt}
                            loading="lazy"
                        />
                    </li>
                ))}
            </ul>
        );
    }
    return showDrafts() ? (
        <ul className="tb-kit-photos">
            {SPACES.map(text => (
                <li
                    className="tb-space"
                    key={text}
                >{text}</li>
            ))}
        </ul>
    ) : null;
};

const Kit = () => (
    <section
        id="kit"
        className="tb-kit grid-light"
        aria-labelledby="kitTitle"
    >
        <div className="tb-container tb-kit-inner">
            <div className="tb-section-title">
                <p className="tb-eyebrow">THE KIT</p>
                <h2
                    className="tb-h2"
                    id="kitTitle"
                >One board. Parts that click in.</h2>
            </div>
            <Photos />
            <div className="tb-kit-columns">
                <dl className="tb-spec-sheet">
                    {SPECS.map(spec => (
                        <div
                            className="tb-spec-row"
                            key={spec.term}
                        >
                            <dt>{spec.term}</dt>
                            <dd>{spec.detail}</dd>
                        </div>
                    ))}
                </dl>
                <div className="tb-kit-order">
                    <p className="tb-kit-price">
                        {isFilled(shop.price) ? shop.price : kitsShip}
                    </p>
                    {!isFilled(shop.price) && showDrafts() ? <p className="tb-space">Your price</p> : null}
                    <p>
                        {isFilled(shop.price) ? `${kitsShip}. ` : 'We’ll publish the price before orders open. '}
                        Leave your email address and you’ll be the first to know.
                    </p>
                    <WaitlistForm
                        formId="notify"
                        idPrefix="kit"
                        label="GET A NOTE WHEN KITS SHIP"
                        showPrivacy
                    />
                    <a
                        className="tb-hero-link"
                        href="/faq"
                    >Questions? See the FAQ <span aria-hidden="true">→</span></a>
                </div>
            </div>
        </div>
    </section>
);

export default Kit;
