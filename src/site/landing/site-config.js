// Fill these in before launch. A value still wrapped in {{ }} is a marked space: on a developer's computer the
// pages show it in yellow, on the live website it is left out (src/site/info/pages.js).
const SITE_CONFIG = {
    // When the first kits ship, for example 'March 2027'. Until it is filled in, the page says "coming soon".
    shipDate: '{{SHIP_DATE}}',
    contactEmail: 'hello@tinkerbit.io',
    social: [
        {label: 'LinkedIn', url: 'https://www.linkedin.com/company/tinker-bit/'},
        {label: 'Facebook', url: 'https://www.facebook.com/profile.php?id=61595876941022'},
        {label: 'Instagram', url: '{{INSTAGRAM_URL}}'},
        {label: 'YouTube', url: '{{YOUTUBE_URL}}'}
    ],
    business: {
        name: '{{BUSINESS_NAME}}',
        address: '{{BUSINESS_ADDRESS}}',
        phone: '{{PHONE_NUMBER}}',
        whatsapp: '{{WHATSAPP_NUMBER}}',
        // Whom to write to about a complaint
        complaints: '{{NAME_FOR_COMPLAINTS}}',
        // The city whose courts decide a dispute
        courts: '{{CITY}}'
    },
    // Photos of the real kit: put the files into src/landing/media and list them in scripts/build-site-assets.js,
    // then name them here as {src: '/static/landing/kit.webp', alt: 'what it shows'}
    kitPhotos: [],
    shop: {
        price: '{{KIT_PRICE}}',
        shipsTo: '{{WHERE_YOU_SHIP}}',
        shippingCost: '{{SHIPPING_COST}}',
        dispatch: '{{DAYS_UNTIL_DISPATCH}}',
        delivery: '{{DELIVERY_DAYS}}',
        returns: '{{RETURN_DAYS}}',
        returnCost: '{{WHO_PAYS_THE_RETURN}}',
        refund: '{{REFUND_DAYS}}',
        warranty: '{{WARRANTY_TIME}}'
    }
};

const isRealUrl = value => /^https?:\/\//.test(value || '');
const isFilled = value => Boolean(value) && !/^\{\{.*\}\}$/.test(value);

const kitsShip = isFilled(SITE_CONFIG.shipDate) ? `First kits ship ${SITE_CONFIG.shipDate}` : 'First kits coming soon';

export {SITE_CONFIG, isFilled, isRealUrl, kitsShip};
