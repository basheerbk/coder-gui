import React from 'react';

import {SITE_CONFIG} from '../landing/site-config';
import {PAGES, isReady} from './pages';
import TextPage, {Fill} from './TextPage.jsx';

const {business, contactEmail, shop} = SITE_CONFIG;

const FACTS = [
    ['Where we ship', 'countries or states', shop.shipsTo],
    ['Shipping cost', 'price of shipping', shop.shippingCost],
    ['We send it within', 'days until dispatch, e.g. 3 working days', shop.dispatch],
    ['It arrives within', 'delivery time, e.g. 5 to 8 days', shop.delivery],
    ['You can return it for', 'return time, e.g. 7 days', shop.returns],
    ['Warranty', 'warranty time, e.g. 6 months', shop.warranty]
];

const Shipping = () => (
    <TextPage
        draft={!isReady(PAGES.find(page => page.id === 'shipping'))}
        eyebrow="SHIPPING AND RETURNS"
        title="Shipping, returns and warranty"
        lead="What happens after you order, and what to do if something isn’t right."
    >
        <p className="privacy-updated">Last updated: 25 December 2026</p>
        <p>You can’t order on this website yet. These rules apply once orders open.</p>

        <h2>At a glance</h2>
        <dl className="info-facts">
            {FACTS.map(([name, label, value]) => (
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
        </dl>

        <h2>Changing or cancelling an order</h2>
        <p>
            Write to <a href={`mailto:${contactEmail}`}>{contactEmail}</a> before we send your kit, and we’ll change or
            cancel the order and pay back everything.
        </p>

        <h2>Returning a kit</h2>
        <ol>
            <li>Write to us within the return time, counted from the day your kit arrives.</li>
            <li>Pack all parts. The board and the modules must be undamaged.</li>
            <li>
                Send the kit to the address we give you. The return is paid by <Fill
                    label="you or the customer"
                    value={shop.returnCost}
                />.
            </li>
        </ol>
        <p>
            Once we have it back and checked it, we return your money to the way you paid within <Fill
                label="refund time, e.g. 7 days"
                value={shop.refund}
            />.
        </p>

        <h2>Damaged, wrong or missing parts</h2>
        <p>
            Send us a photo as soon as you can. We’ll send the right part or pay you back, and you pay nothing for the
            shipping.
        </p>

        <h2>Warranty</h2>
        <p>
            If a part stops working in normal use during the warranty, we repair or replace it. The warranty doesn’t
            cover water, a wrong power supply, mains power or parts that were changed or soldered.
        </p>

        <h2>Questions and complaints</h2>
        <p>
            Write to <Fill
                label="name of the person who handles complaints"
                value={business.complaints}
            /> at <a href={`mailto:${contactEmail}?subject=Complaint`}>{contactEmail}</a> or call <Fill
                label="phone number"
                value={business.phone}
            />. We confirm every complaint within 48 hours and settle it within one month.
        </p>
        <p>
            Seller: <Fill
                label="business name"
                value={business.name}
            />, <Fill
                label="full address"
                value={business.address}
            />.
        </p>
    </TextPage>
);

export default Shipping;
