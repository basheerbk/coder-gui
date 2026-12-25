import React from 'react';

import {kitsShip} from '../site-config';
import WaitlistForm from '../WaitlistForm.jsx';

const FinalCta = () => (
    <section
        className="tb-cta"
        aria-labelledby="ctaTitle"
    >
        <div className="tb-container tb-cta-inner">
            <h2
                className="tb-h2 tb-cta-title"
                id="ctaTitle"
            >Say it. Plug it in. See it work.</h2>
            <div className="tb-cta-form">
                <WaitlistForm
                    idPrefix="cta"
                    label={kitsShip.toUpperCase()}
                    onPurple
                />
            </div>
        </div>
    </section>
);

export default FinalCta;
