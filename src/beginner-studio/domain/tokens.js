import {FONT_BODY, FONT_DISPLAY, FONT_MONO, iotTokens} from '../../iot/theme';

/**
 * Studio wears the TinkerBit brand, like TinkerBit Cloud and the site: purple, ink and gold, Space
 * Grotesk titles over DM Sans. The colours come from src/iot/theme.js; here are the ones only the
 * board and the code need. Every text colour passes 4.5:1 on its background.
 */
const boardColors = {
    pcb: '#6d28d9',
    pcbL: '#7c3aed',
    pcbB: '#4c1d95',
    jackWell: '#0a0a0a'
};

const dark = Object.assign({}, boardColors, iotTokens('dark'), {
    purple: '#C4B5FD',
    analog: '#34D399',
    digital: '#8AB4FF',
    codeBg: '#0E0822',
    codeGutter: '#1A1138',
    canvasGlow: '#1A1138',
    gridDot: 'rgba(185, 166, 245, 0.24)',
    silkscreen: '#e9d5ff',
    controller: '#f5f3ff'
});

const light = Object.assign({}, boardColors, iotTokens('light'), {
    canvas: '#FBF9FF',
    purple: '#6D28D9',
    analog: '#047857',
    digital: '#2563EB',
    codeBg: '#FBF9FF',
    codeGutter: '#F4F0FF',
    canvasGlow: '#FBF9FF',
    gridDot: '#D9CFFA',
    silkscreen: '#faf5ff',
    controller: '#faf5ff'
});

/** The colours of the parts (modules.js), the same in light and dark. */
const K = Object.assign({}, boardColors, {
    accent: '#3b82f6',
    green: '#10b981',
    orange: '#f59e0b',
    purple: '#8b5cf6',
    cyan: '#06b6d4',
    red: '#ef4444',
    analog: '#10b981',
    digital: '#3b82f6'
});

const THEMES = {dark, light};
const THEME_KEY = 'tb_beginner_theme';

const readStoredTheme = () => {
    try {
        return window.localStorage.getItem(THEME_KEY) === 'dark' ? 'dark' : 'light';
    } catch (err) {
        return 'light';
    }
};

const persistTheme = mode => {
    try {
        window.localStorage.setItem(THEME_KEY, mode);
    } catch (err) {
        // ignore
    }
};

const tokensFor = mode => THEMES[mode] || light;

const fontFamily = FONT_BODY;

const baseApp = theme => ({
    fontFamily,
    fontSize: 15,
    background: theme.bg,
    color: theme.text,
    height: '100vh',
    minHeight: '100vh',
    display: 'flex',
    flexDirection: 'column',
    overflow: 'hidden'
});

export {
    FONT_DISPLAY,
    FONT_MONO,
    K,
    THEME_KEY,
    baseApp,
    dark,
    fontFamily,
    light,
    persistTheme,
    readStoredTheme,
    tokensFor
};
