import React from 'react';

import {SITE_CONFIG} from '../landing/site-config';
import {PAGES, isReady, visiblePages} from './pages';
import TextPage, {Fill} from './TextPage.jsx';

const {business, contactEmail} = SITE_CONFIG;
const ready = id => isReady(PAGES.find(page => page.id === id));

const ORDER_RULES = 'shipping, returns and warranty';

const Terms = () => (
    <TextPage
        draft={!ready('terms')}
        eyebrow="TERMS"
        title="Terms of use"
        lead="The rules for this website, Studio, TinkerBit Cloud and our kits, in plain words."
    >
        <p className="privacy-updated">Last updated: 25 December 2026</p>

        <h2>Who we are</h2>
        <p>
            TinkerBit is run by <Fill
                label="business name"
                value={business.name}
            />, <Fill
                label="full address"
                value={business.address}
            />. In these terms, “we” means this business. Write to us at{' '}
            <a href={`mailto:${contactEmail}`}>{contactEmail}</a>.
        </p>

        <h2>Who may use TinkerBit</h2>
        <p>You must be 18 or older. By using TinkerBit you accept these terms.</p>

        <h2>Early access</h2>
        <p>
            Studio and TinkerBit Cloud are in early access and free for now. They can change, have faults or be
            unavailable for a while. If we ever ask for money, we’ll tell you first, and you decide whether to go on.
        </p>

        <h2>Your account and your projects</h2>
        <ul>
            <li>You sign in with your own Google account. You’re responsible for what happens under it.</li>
            <li>Your projects belong to you. We save them in your account, but keep a copy of what matters to you: “My projects” saves one to a file.</li>
            <li>
                What you send to TinkerBit Cloud stays yours. We only use it to run the service for you, as{' '}
                <a href="/privacy">Privacy</a> explains.
            </li>
        </ul>

        <h2>What isn’t allowed</h2>
        <ul>
            <li>Breaking the law or harming other people with TinkerBit</li>
            <li>Trying to get into other people’s accounts or boards</li>
            <li>Overloading or attacking our servers</li>
        </ul>
        <p>If someone does this, we can close their account.</p>

        <h2>Using the kit safely</h2>
        <ul>
            <li>The board and the modules are for low voltage only. Never connect them to mains power.</li>
            <li>
                The kit is for learning and trying things out. Don’t use it where a fault could hurt someone or cause
                damage, such as medical devices, fire or burglar alarms, vehicles or door locks you rely on.
            </li>
            <li>Keep the kit away from small children. It has small parts.</li>
        </ul>

        <h2>Orders</h2>
        <p>
            You can’t order on this website yet. When you can, our rules for{' '}
            {visiblePages().some(page => page.id === 'shipping') ?
                <a href="/shipping">{ORDER_RULES}</a> : ORDER_RULES} also apply.
        </p>

        <h2>Brand and software</h2>
        <p>
            The TinkerBit name, logo and texts belong to us. Studio contains open-source software; those parts keep
            their own licences.
        </p>

        <h2>If something goes wrong</h2>
        <p>
            We do our best, but we can’t promise that everything always works or that no data is ever lost. As far as
            the law allows, we aren’t liable for indirect damage, such as lost data or lost income. Nothing here takes
            away rights that the law gives you as a consumer.
        </p>

        <h2>Changes and law</h2>
        <p>
            If we change something important, we’ll say so on this page and change the date at the top. The law of India
            applies, and the courts in <Fill
                label="city"
                value={business.courts}
            /> decide disputes, unless the law gives you another choice.
        </p>
    </TextPage>
);

export default Terms;
