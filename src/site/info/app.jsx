import PropTypes from 'prop-types';
import React from 'react';

import Contact from './Contact.jsx';
import Faq from './Faq.jsx';
import Shipping from './Shipping.jsx';
import Start from './Start.jsx';
import Terms from './Terms.jsx';

const VIEWS = {contact: Contact, faq: Faq, shipping: Shipping, start: Start, terms: Terms};

// One script for all text pages; the .html file says which one it is (<div id="root" data-page="faq">).
const App = ({page}) => {
    const View = VIEWS[page] || Contact;
    return <View />;
};

App.propTypes = {
    page: PropTypes.string
};

export {VIEWS, App as default};
