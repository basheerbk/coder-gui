import React from 'react';

import {initialClarity} from '../../lib/clarity';
import mount from '../mount';
import App from './app.jsx';

try {
    initialClarity('privacy');
} catch (err) {
    // Clarity must never block the page.
}

mount(<App />);
