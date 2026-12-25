import {SITE_CONFIG, isFilled} from '../landing/site-config';

// The text pages besides Privacy: address, name in the menu and what search engines show. webpack.config.js makes
// one .html file of each; services/site/src/server.mjs and vercel.json know the addresses.
const {business, shop} = SITE_CONFIG;
const PAGES = [
    {
        id: 'start',
        label: 'Getting started',
        title: 'Getting started | TinkerBit',
        description: 'Your first TinkerBit project in five steps, and what to do when something does not work.'
    },
    {
        id: 'faq',
        label: 'FAQ',
        title: 'Questions and answers | TinkerBit',
        description: 'What you need for TinkerBit, how Studio works, and what the kit can and cannot do.'
    },
    {
        id: 'contact',
        label: 'Contact',
        title: 'Contact | TinkerBit',
        description: 'How to reach the TinkerBit team about kits, makerspaces or help with your board.'
    },
    {
        id: 'terms',
        label: 'Terms',
        title: 'Terms | TinkerBit',
        description: 'The rules for using the TinkerBit website, Studio, Cloud and kits.',
        needs: [business.name, business.address, business.courts]
    },
    {
        id: 'shipping',
        label: 'Shipping and returns',
        title: 'Shipping, returns and warranty | TinkerBit',
        description: 'Where TinkerBit ships, how long it takes, and how returns, refunds and the warranty work.',
        needs: [business.name, business.address, business.phone, business.complaints].concat(
            ['shipsTo', 'shippingCost', 'dispatch', 'delivery', 'returns', 'returnCost', 'refund', 'warranty']
                .map(key => shop[key]))
    }
];

const showDrafts = () => process.env.NODE_ENV !== 'production';
// A page with an open space (whose name, how many days) never goes on the live website.
const isReady = page => (page.needs || []).every(isFilled);
const visiblePages = () => PAGES.filter(page => showDrafts() || isReady(page));

export {PAGES, isReady, showDrafts, visiblePages};
