import React from 'react';

import {SiteFooter, SiteHeader} from './chrome.jsx';
import About from './sections/About.jsx';
import FinalCta from './sections/FinalCta.jsx';
import Hero from './sections/Hero.jsx';
import HowItWorks from './sections/HowItWorks.jsx';
import Kit from './sections/Kit.jsx';
import Makerspaces from './sections/Makerspaces.jsx';
import Projects from './sections/Projects.jsx';
import RoomToGrow from './sections/RoomToGrow.jsx';
import useTry from './try/useTry';

import '../tokens.css';
import '../site.css';
import './landing.css';
import './try/try.css';

const App = () => {
    const trying = useTry();
    return (
        <React.Fragment>
            <a
                className="sr-only tb-skip"
                href="#main"
            >Skip to content</a>
            <SiteHeader onHome />
            <main id="main">
                <Hero trying={trying} />
                <HowItWorks />
                <Projects trying={trying} />
                <Kit />
                <RoomToGrow />
                <Makerspaces />
                <About />
                <FinalCta />
            </main>
            <SiteFooter onHome />
        </React.Fragment>
    );
};

export default App;
