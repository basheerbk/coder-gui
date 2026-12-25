import PropTypes from 'prop-types';
import React from 'react';

import {SiteFooter, SiteHeader} from '../landing/chrome.jsx';
import {isFilled} from '../landing/site-config';

import '../tokens.css';
import '../site.css';
import '../privacy/privacy.css';
import './info.css';

/** A detail from site-config.js, or a yellow space that says which one is missing. */
const Fill = ({label, value}) => (isFilled(value) ?
    <React.Fragment>{value}</React.Fragment> :
    <mark className="info-fill">{label}</mark>);

Fill.propTypes = {
    label: PropTypes.string.isRequired,
    value: PropTypes.string
};

const Draft = () => (
    <p
        className="info-draft"
        role="note"
    >
        <b>Draft, not on the live website.</b> The yellow spaces need your details. Have a lawyer read this page
        before you sell the first kit.
    </p>
);

const TextPage = ({children, draft, eyebrow, lead, title}) => (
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
                <p className="tb-eyebrow">{eyebrow}</p>
                <h1>{title}</h1>
                <p className="privacy-lead">{lead}</p>
                {draft ? <Draft /> : null}
                {children}
            </div>
        </main>
        <SiteFooter onHome={false} />
    </React.Fragment>
);

TextPage.propTypes = {
    children: PropTypes.node.isRequired,
    draft: PropTypes.bool,
    eyebrow: PropTypes.string.isRequired,
    lead: PropTypes.node.isRequired,
    title: PropTypes.string.isRequired
};

export {Fill, TextPage as default};
