import React from 'react';

import {initialClarity} from '../../lib/clarity';
import mount, {rootElement} from '../mount';
import App from './app.jsx';

const page = rootElement().getAttribute('data-page');

try {
    initialClarity(page);
} catch (err) {
    // Clarity must never block the page.
}

mount(<App page={page} />);
