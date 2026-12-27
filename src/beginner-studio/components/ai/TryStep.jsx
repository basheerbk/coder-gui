import React from 'react';

import {useStudio} from '../../context/StudioContext.jsx';
import {usesAi} from '../../domain/ai/aiPython';
import {SEND} from '../../domain/friendlyUpload';
import {Button, Note, ui} from '../cloud/wizardUi.jsx';

const NOTHING = 'Nothing';
const UNSURE = 'Not sure';

const TRY = {
    motion: 'Do a move and see what the board thinks it was.',
    sensors: 'Change what the sensors notice and see what the board thinks.',
    camera: 'Show it something and see what it thinks.'
};

/** The block that follows the camera, for a part that is on the board: the light by height, the servo from side to side. */
const followBlock = connections => {
    const has = id => connections.find(c => c.moduleId === id);
    if (has('servo')) {
        return {type: 'set_angle', extras: {cid: has('servo').id, params: {angle: 90, angleVar: 'cameraX'}}, text: 'Turn the servo with it'};
    }
    return has('led') ?
        {type: 'set_brightness', extras: {cid: has('led').id, params: {brightness: 128, brightnessVar: 'cameraY'}}, text: 'Dim the light with it'} :
        null;
};

/** For a camera that knows where something is: one click makes a part follow it. Nothing has to be taught for that. */
const FollowRow = ({look}) => {
    const {K, ai, connections, program, addBlock, setView} = useStudio();
    const s = ui(K);
    const follow = followBlock(connections);
    const used = usesAi(program, ai);
    if (!follow && !used) {
        return null;
    }
    return (
        <div>
            <p style={s.lead}>
                {used ?
                    `Your program follows the camera. It needs no examples, only a ${look.place.toLowerCase()} in the picture.` :
                    `A part can also follow your ${look.place.toLowerCase()}, without any examples.`}
            </p>
            <Button
                K={K}
                kind={used ? 'primary' : 'secondary'}
                onClick={() => {
                    if (!used) {
                        addBlock(follow.type, follow.extras);
                    }
                    setView('code');
                }}
            >
                {used ? 'Open my program' : follow.text}
            </Button>
        </div>
    );
};

/** The things it mixes up most, as a tip, or null when the test went well. */
const weakSpot = (things, check) => {
    const weak = things.find(t => {
        const row = check.perThing[t.id];
        return row && row.total && row.right / row.total < 0.8;
    });
    if (!weak) {
        return null;
    }
    const mixed = check.perThing[weak.id].mixedWith;
    const other = Object.keys(mixed).sort((a, b) => mixed[b] - mixed[a])
        .map(id => things.find(t => t.id === id))
        .find(Boolean);
    return {weak, other};
};

/**
 * Edge AI, step 3: every answer the AI can give, with the one it gives now lit up, how good it is, and the way into
 * the program.
 * @param {object|null} props.look what the camera looks for
 * @param {string|null} props.answer what it thinks now; null when it has nothing to go by
 * @param {boolean} props.live the board is sending, so there are answers
 */
const TryStep = ({kind, one, look, things, check, answer, live, ready}) => {
    const {K, ai, connections, program, addBlock, setView} = useStudio();
    const s = ui(K);
    const answers = things.map(t => t.name)
        .concat(kind === 'motion' ? [NOTHING] : [], look && look.nothing ? [look.nothing] : [], !look || look.taught ? [UNSURE] : []);
    const follow = look && look.place ? followBlock(connections) : null;
    const used = usesAi(program, ai);
    const spot = check ? weakSpot(things, check) : null;
    const use = () => {
        if (!used) {
            addBlock('if_then', {params: {sensor: 'aiAnswer', op: 'is', value: things[0].id}});
        }
        setView('code');
    };
    return (
        <div>
            <p style={s.lead}>
                {live ? TRY[kind] : (kind === 'camera' ? 'Turn on your camera in step 1 to try it.' : 'Connect your board in step 1 to try it.')}
            </p>
            <div aria-hidden="true" style={{display: 'flex', flexWrap: 'wrap', gap: 10}}>
                {answers.map(name => {
                    const on = live && name === answer;
                    return (
                        <span
                            key={name}
                            data-answer={on ? 'on' : undefined}
                            style={{
                                flex: '1 1 120px',
                                textAlign: 'center',
                                padding: '16px 12px',
                                borderRadius: 14,
                                border: `2px solid ${on ? K.ink : K.border}`,
                                background: on ? K.gold : K.panel,
                                boxShadow: on ? K.shadowSmall : 'none',
                                color: on ? K.onGold : K.dim,
                                fontFamily: K.fontDisplay,
                                fontSize: 18,
                                fontWeight: 700
                            }}
                        >
                            {name}
                        </span>
                    );
                })}
            </div>
            <span role="status" aria-live="polite" style={{position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)'}}>
                {live && answer ? `The AI thinks it is: ${answer}` : ''}
            </span>
            {check ? (
                <div style={{fontSize: 15, color: K.sub, marginTop: 14}}>
                    {'In a test on examples it had not seen, it got '}
                    <b style={{color: K.text}}>{`${check.right} of ${check.total} right`}</b>
                    {'.'}
                </div>
            ) : null}
            {spot ? (
                <Note K={K} tone="orange" title={spot.other ? `It mixes up “${spot.weak.name}” and “${spot.other.name}”` : `It is not sure about “${spot.weak.name}” yet`}>
                    {`Record more examples of ${spot.other ? 'both' : 'it'}, or make the ${one}s more different.`}
                </Note>
            ) : null}
            {ready ? (
                <div style={{display: 'flex', gap: 14, alignItems: 'center', flexWrap: 'wrap', marginTop: 16}}>
                    <Button K={K} kind="primary" onClick={use}>{used ? 'Open my program' : 'Use it in my program'}</Button>
                    {follow && !used ? (
                        <Button
                            K={K}
                            onClick={() => {
                                addBlock(follow.type, follow.extras);
                                setView('code');
                            }}
                        >
                            {follow.text}
                        </Button>
                    ) : null}
                    <span style={{fontSize: 14, color: K.dim}}>
                        {kind === 'camera' ?
                            `Then click “${SEND}”. Keep Studio open and the cable in: your laptop does the looking.` :
                            `Then click “${SEND}”.`}
                    </span>
                </div>
            ) : null}
        </div>
    );
};

export {FollowRow, NOTHING, UNSURE};
export default TryStep;
