/*
 * RJ11 jacks and copper on the board drawing, with no three.js imports so the studio's 2D view can
 * use it too. Drawing units are SVG-style (y down); multiply by HUB_SCALE for world units, which
 * makes the jacks match the modules' sockets.
 */
const S = 0.375;

const f1 = n => Math.round(n * 10) / 10;

/** Polyline with chamfered corners as an SVG path. */
const pathD = (pts, c = 6) => {
    let d = `M${f1(pts[0][0])},${f1(pts[0][1])}`;
    for (let i = 1; i < pts.length - 1; i++) {
        const [ax, ay] = pts[i - 1];
        const [bx, by] = pts[i];
        const [cx, cy] = pts[i + 1];
        const l1 = Math.hypot(bx - ax, by - ay);
        const l2 = Math.hypot(cx - bx, cy - by);
        const r = Math.min(c, l1 / 2, l2 / 2);
        d += ` L${f1(bx - ((bx - ax) / l1 * r))},${f1(by - ((by - ay) / l1 * r))}` +
            ` L${f1(bx + ((cx - bx) / l2 * r))},${f1(by + ((cy - by) / l2 * r))}`;
    }
    const last = pts[pts.length - 1];
    return `${d} L${f1(last[0])},${f1(last[1])}`;
};

const SIDE = {W: 'left', E: 'right', N: 'top', S: 'bottom'};
const OPEN_ROT = {W: 0, E: Math.PI, N: -Math.PI / 2, S: Math.PI / 2};

const portKind = id => {
    if (/^A\d/.test(id)) {
        return 'analog';
    }
    if (/^I2C/.test(id)) {
        return 'i2c';
    }
    return 'digital';
};

const STRIPES = {
    analog: {dark: '#10b981', light: '#10b981'},
    i2c: {dark: '#06b6d4', light: '#06b6d4'},
    digital: {dark: '#8b5cf6', light: '#8b5cf6'}
};

/**
 * A jack in world units from its board's top-left corner; pos.x/y is the mouth.
 * b: {id, open, x, y, w, d, desc}; open is the board edge the plug enters from, the rest its housing's
 * box in drawing units.
 */
const jackRecord = b => {
    const side = SIDE[b.open];
    const cx = (b.x + (b.w / 2)) * S;
    const cy = (b.y + (b.d / 2)) * S;
    const mouth = {
        left: [b.x * S, cy],
        right: [(b.x + b.w) * S, cy],
        top: [cx, b.y * S],
        bottom: [cx, (b.y + b.d) * S]
    }[side];
    const kind = portKind(b.id);
    const vertical = side === 'top' || side === 'bottom';
    return {
        id: b.id,
        label: b.id,
        desc: b.desc,
        side,
        kind,
        open: b.open,
        pos: {x: mouth[0], y: mouth[1], cableX: mouth[0], cableY: mouth[1]},
        footprint: {x: b.x * S, y: b.y * S, w: b.w * S, d: b.d * S},
        jack: {D: (vertical ? b.d : b.w) * S, Wd: (vertical ? b.w : b.d) * S},
        colors: STRIPES[kind]
    };
};

export {S as HUB_SCALE, OPEN_ROT, pathD, jackRecord};
