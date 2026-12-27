import {useEffect} from 'react';

// Buttons in Studio and TinkerBit Cloud have inline styles, which cannot say "while the mouse is on it". This can.
// A button with --tb-fill (fillOf) lifts off the page like the ones on the website; one without a background, such as
// an icon or a text link, gets a soft one, and so does a white one with the class tb-paper; every other button changes
// its shade a little.
// Chrome keeps `background: transparent` as `background: none`, other browsers as it is.
const CSS = `
button { border-radius: 10px; }
button, [style*="--tb-fill"] { transition: transform .1s ease, box-shadow .1s ease, background-color .1s ease, border-color .1s ease, filter .1s ease; }
@media (hover: hover) {
  button:not(:disabled):hover { filter: brightness(var(--tb-shade)); }
  button[style*="background: none"]:not(:disabled):hover, button[style*="background: transparent"]:not(:disabled):hover { filter: none; background: var(--tb-tint) !important; box-shadow: 0 0 0 1px var(--tb-tint); }
  .tb-paper:not(:disabled):hover { filter: none; background: var(--tb-paper) !important; border-color: var(--tb-paper-edge) !important; }
  [role="menuitem"]:hover { background: var(--tb-tint) !important; box-shadow: none !important; }
  [style*="--tb-fill"]:not(:disabled):hover { filter: none; background: var(--tb-fill) !important; border-color: var(--tb-edge) !important; box-shadow: 4px 4px 0 var(--tb-drop) !important; transform: translate(-1px, -1px); }
}
button:not(:disabled):active { filter: brightness(var(--tb-shade)); }
[style*="--tb-fill"]:not(:disabled):active { transform: translate(2px, 2px); box-shadow: 1px 1px 0 var(--tb-drop) !important; }
@media (prefers-reduced-motion: reduce) { button, [style*="--tb-fill"] { transition: none; } [style*="--tb-fill"]:hover, [style*="--tb-fill"]:active { transform: none !important; } }
`;

/**
 * @param {string} fill the button's colour while the mouse is on it
 * @param {string} edge its outline then
 * @param {string} drop its shadow then
 * @returns {object} inline style that makes a button lift
 */
const fillOf = (fill, edge, drop) => ({'--tb-fill': fill, '--tb-edge': edge, '--tb-drop': drop});

/** Adds the styles above to the page. dark: the page's colours are dark. */
const useButtonHover = dark => {
    useEffect(() => {
        const el = document.createElement('style');
        el.setAttribute('data-tb-buttons', '1');
        el.textContent = CSS;
        document.head.appendChild(el);
        return () => el.parentNode && el.parentNode.removeChild(el);
    }, []);
    useEffect(() => {
        const {style} = document.documentElement;
        style.setProperty('--tb-shade', dark ? '1.2' : '0.94');
        style.setProperty('--tb-tint', dark ? 'rgba(185, 166, 245, 0.24)' : 'rgba(91, 43, 209, 0.15)');
        style.setProperty('--tb-paper', dark ? '#2B2054' : '#F4F0FF');
        style.setProperty('--tb-paper-edge', dark ? '#B9A6F5' : '#5B2BD1');
    }, [dark]);
};

export {fillOf, useButtonHover};
