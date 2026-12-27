import React, {useEffect, useRef} from 'react';

import {useStudio} from '../../context/StudioContext.jsx';
import {useUpload} from '../../context/UploadContext.jsx';
import {cables} from '../../domain/guide';
import buttonStyle from '../shared/buttonStyle';
import PartPicture from '../shared/PartPicture.jsx';

const Row = ({K, picture, name, to}) => (
    <li style={{display: 'flex', alignItems: 'center', gap: 10, minHeight: 40}}>
        {picture}
        <span style={{flex: 1, minWidth: 0, fontWeight: 600}}>{name}</span>
        <span style={{fontSize: 14, fontWeight: 700, background: K.greenSoft, color: K.greenText, borderRadius: 8, padding: '4px 9px', whiteSpace: 'nowrap'}}>
            {to}
        </span>
    </li>
);

const UsbPicture = ({K}) => (
    <svg width="44" height="24" viewBox="0 0 24 24" fill="none" stroke={K.sub} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M9 2v4M15 2v4M7 6h10v5a5 5 0 0 1-10 0V6zM12 16v6" />
    </svg>
);

/** Under the gold button, before a program goes to a board that has other parts plugged in: what goes where. */
const PlugNote = ({onReady}) => {
    const {K, connections} = useStudio();
    const {connected} = useUpload();
    const go = useRef(null);
    const wires = cables(connections);
    useEffect(() => {
        go.current.focus();
    }, []);
    return (
        <div data-plug>
            <b>{wires.length ? 'Plug these in:' : 'Plug in your board:'}</b>
            <ul style={{listStyle: 'none', margin: '6px 0 0', padding: 0, maxHeight: '50vh', overflowY: 'auto'}}>
                {wires.map(w => (
                    <Row key={w.id} K={K} name={w.name} to={w.jack} picture={<PartPicture id={w.moduleId} width={44} height={32} />} />
                ))}
                {connected ? null : <Row K={K} name="USB cable" to="Computer" picture={<UsbPicture K={K} />} />}
            </ul>
            {connected ? null : (
                <div style={{marginTop: 8, color: K.sub}}>
                    {'If Chrome shows a list, choose the one that starts with '}
                    <b style={{color: K.text}}>{'USB JTAG'}</b>
                    {'.'}
                </div>
            )}
            <button ref={go} type="button" onClick={onReady} style={Object.assign(buttonStyle(K, 'primary'), {width: '100%', marginTop: 12})}>
                {'All plugged in'}
            </button>
        </div>
    );
};

export default PlugNote;
