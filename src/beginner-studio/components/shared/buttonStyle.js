import {fillOf} from '../../../lib/button-hover';

/**
 * How every button in Studio looks. One gold button per screen is the next thing to do; `primary` is the
 * purple one of a dialog, `quiet` is for things a beginner can leave alone.
 */
const FILLS = {
    primary: K => ({background: K.accent, color: K.onAccent, borderColor: K.ink, boxShadow: K.shadowSmall}),
    gold: K => ({background: K.gold, color: K.onGold, borderColor: K.ink, boxShadow: K.shadowSmall}),
    danger: K => ({background: K.red, color: K.onAccent, borderColor: K.ink, boxShadow: K.shadowSmall}),
    secondary: K => ({background: K.panel, color: K.text, borderColor: K.ink, boxShadow: 'none'}),
    quiet: K => ({background: K.panel, color: K.text, borderColor: K.border, boxShadow: 'none'})
};

/** While the mouse is on it: [colour, outline]. */
const HOVER = {
    primary: K => [K.accentHover, K.ink],
    gold: K => [K.goldHover, K.ink],
    danger: K => [K.redHover, K.ink],
    secondary: K => [K.lilac, K.ink],
    quiet: K => [K.lilac, K.accent]
};

/**
 * @param {object} K theme colours
 * @param {string} [kind] primary, gold, danger, secondary or quiet
 * @param {boolean} [disabled] greyed out
 * @param {boolean} [small] for toolbars and lists
 * @returns {object} inline style
 */
const buttonStyle = (K, kind = 'secondary', disabled = false, small = false) => Object.assign({
    borderWidth: 2,
    borderStyle: 'solid',
    borderRadius: small ? 10 : 12,
    padding: small ? '0 12px' : '0 18px',
    minHeight: small ? 36 : 44,
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    fontFamily: 'inherit',
    fontSize: small ? 14 : 15,
    fontWeight: 700,
    lineHeight: 1.2,
    whiteSpace: 'nowrap',
    cursor: disabled ? 'not-allowed' : 'pointer',
    opacity: disabled ? 0.55 : 1
}, (FILLS[kind] || FILLS.secondary)(K), fillOf(...(HOVER[kind] || HOVER.secondary)(K), K.drop), disabled ? {boxShadow: 'none'} : null);

export default buttonStyle;
