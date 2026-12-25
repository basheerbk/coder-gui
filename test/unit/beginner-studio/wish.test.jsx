import React from 'react';
import ReactDOM from 'react-dom';
import {act} from 'react-dom/test-utils';

import StartView from '../../../src/beginner-studio/components/projects/StartView.jsx';
import WishBar from '../../../src/beginner-studio/components/wish/WishBar.jsx';
import ChatButton from '../../../src/beginner-studio/components/wish/ChatButton.jsx';
import WishChat from '../../../src/beginner-studio/components/wish/WishChat.jsx';
import {StudioProvider, useStudio} from '../../../src/beginner-studio/context/StudioContext.jsx';
import {UploadProvider} from '../../../src/beginner-studio/context/UploadContext.jsx';
import {usedCloudControls} from '../../../src/beginner-studio/domain/cloudReadings';
import {programSentence} from '../../../src/beginner-studio/domain/guide';
import {generatePython} from '../../../src/beginner-studio/domain/pycodegen';
import {TEMPLATES} from '../../../src/beginner-studio/domain/templates';
import {describeProject, projectFrom, readAnswer} from '../../../src/beginner-studio/domain/wish/answer';
import {aiReady, buildWish} from '../../../src/beginner-studio/domain/wish/ask';
import {WISH_PARTS, kitText} from '../../../src/beginner-studio/domain/wish/kit';
import {answerFromWords, closeTo} from '../../../src/beginner-studio/domain/wish/words';
import {askGemini} from '../../../lib/wish/gemini.cjs';
import {addWishRoutes} from '../../../tools/wish-dev-server';

jest.mock('../../../src/beginner-studio/domain/sound', () => ({
    playConnect: () => {},
    playDisconnect: () => {},
    playTick: () => {}
}));

const NIGHT = {
    can: true,
    say: 'The light comes on when it is dark.',
    name: 'Night Light',
    parts: [{id: 'ldr1', part: 'ldr'}, {id: 'led1', part: 'led'}],
    program: [
        {do: 'if', of: 'ldr1', is: true, then: [{do: 'set_on', part: 'led1', on: true}], else: [{do: 'set_on', part: 'led1', on: false}]},
        {do: 'wait', seconds: 0.2}
    ]
};
const withProgram = (program, parts = NIGHT.parts) => projectFrom({parts, program, name: 'x', say: 'x'});

describe('checking an answer', () => {
    test('a good answer becomes a project', () => {
        const made = projectFrom(NIGHT);
        expect(made.connections.map(c => c.moduleId)).toEqual(['ldr', 'led']);
        expect(new Set(made.connections.map(c => c.portId)).size).toBe(2);
        expect(programSentence(made.program, made.connections))
            .toBe('when the Light sensor says it is dark, the LED turns on; if not, the LED turns off.');
        expect(made.name).toBe('Night Light');
    });

    test('every ready-made project without Edge AI can be told and built again, with the same program', () => {
        const plain = TEMPLATES.filter(t => !t.ai);
        expect(plain.length).toBeGreaterThan(40);
        plain.forEach(t => {
            const told = describeProject(t.connections, t.program);
            const made = projectFrom(JSON.parse(JSON.stringify({parts: told.parts, program: told.program})));
            expect([t.id, made.problems]).toEqual([t.id, undefined]); // eslint-disable-line no-undefined
            expect(generatePython(made.connections, made.program)).toBe(generatePython(t.connections, t.program));
        });
    });

    test('"is not" turns the two sides around', () => {
        const made = withProgram([{do: 'if', of: 'ldr1', is: false, then: [{do: 'set_on', part: 'led1', on: true}]}]);
        expect(made.program[0].children).toEqual([]);
        expect(made.program[0].elseChildren).toHaveLength(1);
    });

    test('unknown parts, blocks and readings are refused, with the reason', () => {
        expect(withProgram([], [{id: 'a', part: 'laser'}]).problems[0]).toContain('no part "laser"');
        expect(withProgram([], [{id: 'c', part: 'rfid'}]).problems[0]).toContain('no part "rfid"');
        expect(withProgram([{do: 'explode', part: 'led1'}]).problems[0]).toContain('no block "explode"');
        expect(withProgram([{do: 'set_on', part: 'led9'}]).problems[0]).toContain('needs a part');
        expect(withProgram([{do: 'write_value', of: 'led1'}]).problems[0]).toContain('not a reading');
        expect(withProgram([{do: 'if', of: 'ultra1', op: '<', number: 5, then: []}]).problems[0]).toContain('not a reading');
        expect(withProgram([]).problems).toEqual(['The program is empty.']);
    });

    test('names of JavaScript itself are no blocks or parts', () => {
        ['constructor', '__proto__', 'toString', 'hasOwnProperty'].forEach(name => {
            expect(withProgram([{do: name, part: 'led1'}]).problems).toHaveLength(1);
            expect(withProgram([{do: 'set_on', part: name}]).problems).toHaveLength(1);
            expect(withProgram([{do: 'write_value', of: name}]).problems).toHaveLength(1);
            expect(withProgram([], [{id: 'a', part: name}]).problems.length).toBeGreaterThan(0);
        });
    });

    test('too many parts for the jacks, and a second one of a part the board takes once', () => {
        const leds = [1, 2, 3, 4, 5].map(n => ({id: `led${n}`, part: 'led'}));
        expect(withProgram([{do: 'wait', seconds: 1}], leds).problems.join()).toContain('No jack is left');
        const motors = [{id: 'm1', part: 'l293d'}, {id: 'm2', part: 'l293d'}];
        expect(withProgram([{do: 'wait', seconds: 1}], motors).problems.join()).toMatch(/only one|No jack/);
    });

    test('numbers are kept within what a student could choose, and odd ones get the usual value', () => {
        const parts = [{id: 'led1', part: 'led'}, {id: 'servo1', part: 'servo'}];
        const made = withProgram([
            {do: 'set_brightness', part: 'led1', brightness: 9999},
            {do: 'set_angle', part: 'servo1', angle: -40},
            {do: 'blink', part: 'led1', seconds: 'fast'},
            {do: 'wait', seconds: 1e9}
        ], parts);
        expect(made.program.map(b => b.params)).toMatchObject([{brightness: 255}, {angle: 0}, {ms: 500}, {seconds: 3600}]);
    });

    test('text cannot break out of the program', () => {
        const made = withProgram([{do: 'write', text: 'hi")\nimport os\nprint("'}, {do: 'wait', seconds: 1}]);
        const code = generatePython(made.connections, made.program);
        expect(code.split('\n').some(line => /^\s*import os/.test(line))).toBe(false);
    });

    test('a program without a pause gets one, and one that is far too long or deep is not taken as it is', () => {
        const made = withProgram([{do: 'if', of: 'ldr1', is: true, then: [{do: 'set_on', part: 'led1', on: true}]}]);
        expect(made.program[made.program.length - 1].type).toBe('wait');
        const long = Array(200).fill({do: 'set_on', part: 'led1', on: true});
        expect(withProgram(long).problems.join()).toContain('too long');
        let deep = {do: 'wait', seconds: 1};
        for (let i = 0; i < 5000; i++) {
            deep = {do: 'repeat', times: 2, then: [deep]};
        }
        expect(() => withProgram([deep])).not.toThrow();
    });

    test('parts that no block uses are left out', () => {
        const parts = NIGHT.parts.concat({id: 'buzzer1', part: 'buzzer'});
        expect(projectFrom(Object.assign({}, NIGHT, {parts})).connections.map(c => c.moduleId)).toEqual(['ldr', 'led']);
    });

    test('anything that is no answer is refused without an error', () => {
        [null, [], 'x', 5, {}, {parts: 'x', program: 'y'}, {parts: [null], program: [null, 5]}].forEach(bad => {
            expect(projectFrom(bad).problems.length).toBeGreaterThan(0);
        });
        ['', 'sorry', '{', '}{', '[1]', '{"can": tru}'].forEach(text => expect(readAnswer(text)).toBe(null));
        expect(readAnswer('Here:\n```json\n{"can": false}\n```')).toEqual({can: false});
    });

    test('a change keeps the parts in their jacks', () => {
        const before = projectFrom(NIGHT);
        const now = describeProject(before.connections, before.program);
        const after = projectFrom({
            parts: now.parts.concat({id: 'buzzer1', part: 'buzzer'}),
            program: now.program.concat({do: 'beep', part: 'buzzer1', seconds: 0.1})
        }, now.keep);
        expect(after.connections.slice(0, 2)).toEqual(before.connections);
        expect(after.connections).toHaveLength(3);
        expect(new Set(after.connections.map(c => c.portId)).size).toBe(3);
    });

    test('a project with Edge AI is not told', () => {
        const ai = TEMPLATES.find(t => t.ai);
        expect(describeProject(ai.connections, ai.program)).toBe(null);
    });

    test('Cloud: a switch, a slider and an alert', () => {
        const parts = [{id: 'cloud1', part: 'cloud'}, {id: 'led1', part: 'led'}, {id: 'btn1', part: 'btn'}];
        const made = withProgram([
            {do: 'if', of: 'cloud1.cloudSwitch1', is: true, then: [{do: 'set_brightness', part: 'led1', follow: 'cloud1.cloudSlider1'}], else: [{do: 'set_on', part: 'led1', on: false}]},
            {do: 'if', of: 'btn1', is: true, then: [{do: 'cloud_alert', part: 'cloud1', text: 'വാതിൽ തുറന്നു'}, {do: 'wait', seconds: 2}]}
        ], parts);
        expect(made.connections.find(c => c.moduleId === 'cloud').portId).toBe('ONBOARD');
        expect(usedCloudControls(made.program)).toEqual(['slider1', 'switch1']);
        expect(made.program[1].children[0].params.text).toBe('വാതിൽ തുറന്നു');
        expect(generatePython(made.connections, made.program)).toContain('cloud.alert(');
    });

    test('a reading where a number goes is followed, not dropped', () => {
        const parts = [{id: 'cloud1', part: 'cloud'}, {id: 'led1', part: 'led'}];
        const made = withProgram([{do: 'set_brightness', part: 'led1', brightness: 'cloud1.cloudSlider1'}, {do: 'wait', seconds: 0.1}], parts);
        expect(made.program[0].params.brightnessVar).toBe('cloudSlider1');
        expect(withProgram([{do: 'set_brightness', part: 'led1', brightness: 'bright'}], parts).problems[0]).toContain('not a reading');
    });

    test('Cloud that does nothing is refused', () => {
        const parts = [{id: 'cloud1', part: 'cloud'}, {id: 'led1', part: 'led'}];
        expect(withProgram([{do: 'set_on', part: 'led1', on: true}, {do: 'wait', seconds: 1}], parts).problems[0]).toContain('cloud does nothing');
    });

    test('Cloud stays without a block, and never with Bluetooth', () => {
        const parts = [{id: 'cloud1', part: 'cloud'}, {id: 'dht1', part: 'dht'}];
        const made = withProgram([{do: 'write_value', of: 'dht1.temperature'}, {do: 'wait', seconds: 2.5}], parts);
        expect(made.connections.map(c => c.moduleId)).toEqual(['cloud', 'dht']);
        expect(withProgram([{do: 'wait', seconds: 1}], parts.concat({id: 'ble1', part: 'ble'})).problems.join()).toContain('cannot run together');
    });
});

describe('what the AI is told', () => {
    test('every part a wish can use, that there is a Cloud, and its own example is a good answer', () => {
        const text = kitText();
        WISH_PARTS.forEach(mod => expect(text).toContain(`- ${mod.id} (`));
        expect(text).toContain('- cloud (');
        expect(text).toContain('Never ask for a WiFi name');
        expect(text).not.toContain('no internet');
        const example = text.split('\n').find(line => line.indexOf('{"can": true') === 0);
        expect(projectFrom(JSON.parse(example.replace(/"\.\.\."/g, '"x"'))).problems).toBeUndefined();
    });
});

describe('a wish without an AI', () => {
    const built = wish => {
        const made = projectFrom(answerFromWords(wish));
        return programSentence(made.program, made.connections);
    };
    test('goes by its words', () => {
        expect(built('Turn on a light when it gets dark')).toContain('when the Light sensor says it is dark, the LED turns on');
        expect(built('beep if something comes closer than 15 cm')).toContain('less than 15 cm, the Buzzer beeps');
        expect(built('turn on a fan when it is hotter than 28 degrees')).toContain('more than 28 °C, the motor spins');
        expect(built('open the door when I press the button')).toContain('the Servo turns to 90°');
        expect(built('make the led blink')).toBe('the LED blinks.');
    });

    test('says so when the words are not enough, and names projects that come close', () => {
        ['', 'a robot that dances', 'count my steps with a light', 'send my mum a photo', '😀'].forEach(w => expect(answerFromWords(w)).toBe(null));
        expect(closeTo('something with a plant')[0].name).toMatch(/plant|garden|soil/i);
        expect(closeTo('control the light from my phone')[0].name).toMatch(/^Phone/);
        expect(closeTo('')).toEqual([]);
    });
});

describe('asking', () => {
    const realFetch = window.fetch;
    let said;
    let sent;
    beforeEach(() => {
        said = [];
        sent = [];
        global.fetch = (url, options) => {
            if (!options) {
                return Promise.resolve({ok: true, json: () => Promise.resolve({ready: true})});
            }
            sent.push(JSON.parse(options.body));
            return Promise.resolve({ok: true, json: () => Promise.resolve(said.shift())});
        };
    });
    afterEach(() => {
        global.fetch = realFetch;
    });

    test('a good answer is built, and only the wish and the kit are sent', async () => {
        said = [{text: JSON.stringify(NIGHT)}];
        const made = await buildWish('a light for the night', null, true);
        expect(made.by).toBe('ai');
        expect(made.project.name).toBe('Night Light');
        expect(Object.keys(sent[0]).sort()).toEqual(['messages', 'system']);
        expect(sent[0].messages).toEqual([{role: 'student', text: 'The student\'s wish:\n"a light for the night"'}]);
    });

    test('a wrong answer is sent back once with what was wrong', async () => {
        said = [{text: '{"can": true, "parts": [{"id": "x", "part": "laser"}], "program": []}'}, {text: JSON.stringify(NIGHT)}];
        const made = await buildWish('a light for the night', null, true);
        expect(made.project.name).toBe('Night Light');
        expect(sent).toHaveLength(2);
        expect(sent[1].messages[2].text).toContain('no part "laser"');
    });

    test('two wrong answers: Studio goes by the words, and says why', async () => {
        said = [{text: 'hello'}, {text: '{}'}];
        const made = await buildWish('beep when something is close', null, true);
        expect(made.by).toBe('words');
        expect(made.note).toContain('did not fit');
        expect(sent).toHaveLength(2);
    });

    test('after a slow wrong answer it does not ask again', async () => {
        const now = Date.now;
        let clock = 0;
        Date.now = () => clock;
        const quick = global.fetch;
        global.fetch = (url, options) => {
            clock += 20000;
            return quick(url, options);
        };
        said = [{text: 'hello'}, {text: JSON.stringify(NIGHT)}];
        try {
            expect((await buildWish('beep when something is close', null, true)).by).toBe('words');
        } finally {
            Date.now = now;
        }
        expect(sent).toHaveLength(1);
    });

    test('no AI left for today', async () => {
        said = [{code: 'limit'}, {code: 'limit'}];
        expect((await buildWish('beep when something is close', null, true)).note).toContain('no answers left');
        const none = await buildWish('a robot that dances', null, true);
        expect(none.no).toContain('no answers left');
    });

    test('the AI says it cannot be built', async () => {
        said = [{text: '{"can": false, "say": "There is no camera in the kit."}'}];
        const made = await buildWish('take a photo when the button is pressed', null, true);
        expect(made.no).toBe('There is no camera in the kit.');
        expect(made.project).toBeUndefined();
    });

    test('a change sends the blocks, and leaves the project alone when it fails', async () => {
        const open = projectFrom(NIGHT);
        said = [{code: 'offline'}];
        const made = await buildWish('make it blink', open, true);
        expect(sent[0].messages[0].text).toContain('"part":"ldr"');
        expect(made.no).toContain('Your project is as it was');
    });

    test('a question is answered with the jacks and the chat so far, and changes nothing', async () => {
        const open = projectFrom(NIGHT);
        said = [{text: '{"can": false, "say": "Cover the sensor with your hand."}'}];
        const chat = Array(9).fill(null).map((x, i) => ({from: i % 2 ? 'ai' : 'me', text: `line ${i}`}));
        const made = await buildWish('how do I try it?', open, true, chat);
        expect(made.no).toBe('Cover the sensor with your hand.');
        const told = sent[0].messages[0].text;
        expect(told).toMatch(/"jack":"D\d"/);
        expect(told).toContain('line 8');
        expect(told).not.toContain('line 2');
    });

    test('without the dev server there is no AI', async () => {
        global.fetch = () => Promise.reject(new Error('offline'));
        expect(await aiReady()).toBe(false);
        global.fetch = () => Promise.resolve({ok: true, json: () => Promise.reject(new Error('a web page'))});
        expect(await aiReady()).toBe(false);
    });
});

describe('the way to Gemini', () => {
    const KEY = 'test-key-not-real';
    const question = {system: 'rules', messages: [{role: 'student', text: 'wish'}, {role: 'ai', text: 'a'}, {role: 'student', text: 'b'}]};
    const reply = (status, body) => ({ok: status === 200, status, json: () => Promise.resolve(body)});
    const text = t => reply(200, {candidates: [{finishReason: 'STOP', content: {parts: [{thought: true, text: 'hm'}, {text: t}]}}]});
    const realAbort = global.AbortController;
    beforeEach(() => {
        global.AbortController = class {
            abort () {} // eslint-disable-line class-methods-use-this
        };
    });
    afterEach(() => {
        global.AbortController = realAbort;
    });

    test('the key goes in the header, never in the address or the text', async () => {
        const calls = [];
        const got = await askGemini(question, {GEMINI_API_KEY: KEY}, (url, options) => {
            calls.push({url, options});
            return Promise.resolve(text('{}'));
        });
        expect(got.text).toBe('{}');
        expect(JSON.stringify(got)).not.toContain(KEY);
        expect(calls[0].url).not.toContain(KEY);
        expect(calls[0].options.body).not.toContain(KEY);
        expect(calls[0].options.headers['x-goog-api-key']).toBe(KEY);
        expect(JSON.parse(calls[0].options.body).contents.map(c => c.role)).toEqual(['user', 'model', 'user']);
    });

    test('the second model steps in when the first is busy, gone or used up', async () => {
        for (const status of [404, 429, 503]) {
            let n = 0;
            const got = await askGemini(question, {GEMINI_API_KEY: KEY}, () => Promise.resolve(n++ ? text('ok') : reply(status, {}))); // eslint-disable-line no-await-in-loop
            expect(got.text).toBe('ok');
        }
    });

    test('the second model steps in when the first takes too long', async () => {
        const asked = [];
        const got = await askGemini(question, {GEMINI_API_KEY: KEY}, url => {
            asked.push(url);
            return asked.length > 1 ? Promise.resolve(text('ok')) : Promise.reject(Object.assign(new Error('aborted'), {name: 'AbortError'}));
        });
        expect(got.text).toBe('ok');
        expect(new Set(asked).size).toBe(2);
    });

    test('says what went wrong', async () => {
        const code = async answer => (await askGemini(question, {GEMINI_API_KEY: KEY}, () => answer)).code;
        expect((await askGemini(question, {})).code).toBe('no_key');
        expect(await code(Promise.resolve(reply(400, {error: {message: 'API key not valid.'}})))).toBe('bad_key');
        expect(await code(Promise.resolve(reply(403, {})))).toBe('bad_key');
        expect(await code(Promise.resolve(reply(429, {})))).toBe('limit');
        expect(await code(Promise.resolve(reply(200, {promptFeedback: {blockReason: 'SAFETY'}})))).toBe('blocked');
        expect(await code(Promise.resolve(reply(200, {candidates: [{finishReason: 'MAX_TOKENS', content: {parts: [{text: '{'}]}}]})))).toBe('cut');
        expect(await code(Promise.reject(new Error('no network')))).toBe('offline');
    });

    test('only this computer may ask', async () => {
        let handler;
        addWishRoutes({use: (path, h) => {
            handler = h;
        }}, () => ({GEMINI_API_KEY: KEY}));
        const call = async (address, host, method = 'GET', type) => {
            const res = {setHeader: () => {}, end: body => {
                res.body = body;
            }};
            await handler({method, socket: {remoteAddress: address}, headers: {host, 'content-type': type}}, res);
            return [res.statusCode, res.body];
        };
        expect(await call('127.0.0.1', 'localhost:8602')).toEqual([200, '{"ready":true}']);
        expect((await call('192.168.1.7', 'localhost:8602'))[0]).toBe(403);
        expect((await call('127.0.0.1', 'evil.example'))[0]).toBe(403);
        expect((await call('127.0.0.1', 'localhost:8602', 'POST', 'text/plain'))[0]).toBe(405);
    });
});

describe('the wish box in Studio', () => {
    const realFetch = window.fetch;
    let root;
    let studio;
    let answers;
    const Probe = () => {
        studio = useStudio();
        return null;
    };
    const settle = () => new Promise(resolve => setTimeout(resolve, 20));
    const open = async () => {
        root = document.createElement('div');
        document.body.appendChild(root);
        act(() => {
            ReactDOM.render(
                <StudioProvider user={null}>
                    <UploadProvider><Probe /><StartView /><WishBar /><ChatButton /><WishChat /></UploadProvider>
                </StudioProvider>, root);
        });
        await settle();
    };
    const type = (selector, value) => act(() => {
        const input = root.querySelector(selector);
        Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), 'value').set.call(input, value);
        input.dispatchEvent(new Event('input', {bubbles: true}));
    });
    const submit = async selector => {
        act(() => {
            root.querySelector(selector).dispatchEvent(new Event('submit', {bubbles: true, cancelable: true}));
        });
        await settle();
    };
    const useAi = () => {
        global.fetch = (url, options) => Promise.resolve({
            ok: true,
            json: () => Promise.resolve(options ? answers.shift() : {ready: true})
        });
    };
    beforeEach(() => {
        answers = [];
        const data = {};
        Object.defineProperty(window, 'localStorage', {
            value: {
                getItem: k => (k in data ? data[k] : null),
                setItem: (k, v) => {
                    data[k] = String(v);
                },
                removeItem: k => {
                    delete data[k];
                },
                key: i => Object.keys(data)[i],
                get length () {
                    return Object.keys(data).length;
                }
            },
            configurable: true,
            writable: true
        });
        global.fetch = () => Promise.reject(new Error('offline'));
    });
    afterEach(() => {
        act(() => {
            ReactDOM.unmountComponentAtNode(root);
        });
        root.remove();
        global.fetch = realFetch;
    });

    test('builds from the words without an AI', async () => {
        await open();
        expect(root.querySelector('[data-wish-by]')).toBe(null);
        type('#tb-wish', 'Turn on a light when it gets dark');
        await submit('section form');
        expect(studio.view).toBe('build');
        expect(studio.connections.map(c => c.moduleId)).toEqual(['ldr', 'led']);
        expect(root.querySelector('[data-wish]').textContent).toContain('Built from your wish');
        expect(root.querySelector('aside')).toBe(null);
        expect(root.textContent).not.toContain('AI chat');
    });

    test('a wish nobody understands leaves everything as it is', async () => {
        await open();
        type('#tb-wish', 'a robot that dances');
        await submit('section form');
        expect(studio.view).toBe('start');
        expect(studio.connections).toEqual([]);
        expect(root.querySelector('[role=alert]').textContent).toContain('did not understand');
    });

    const said = () => [...root.querySelectorAll('[data-said]')].map(b => b.textContent);
    const press = label => act(() => {
        [...root.querySelectorAll('button')].find(b => (b.getAttribute('aria-label') || b.textContent) === label)
            .dispatchEvent(new MouseEvent('click', {bubbles: true}));
    });
    const builtByAi = async () => {
        useAi();
        await open();
        answers = [{text: JSON.stringify(NIGHT)}];
        type('#tb-wish', 'a night light');
        await submit('section form');
    };
    const BEEP = {
        say: 'It beeps too now.',
        parts: NIGHT.parts.concat({id: 'buzzer1', part: 'buzzer'}),
        program: NIGHT.program.concat({do: 'beep', part: 'buzzer1', seconds: 0.1})
    };

    test('with the AI there is a chat: build, change, undo', async () => {
        await builtByAi();
        expect(said()).toEqual(['a night light', 'The light comes on when it is dark.']);
        expect(root.querySelector('[data-wish]')).toBe(null);
        expect(root.querySelector('aside').textContent).toMatch(/^AI chat×/);
        const id = studio.projectId;
        const jacks = studio.connections.map(c => c.portId);

        answers = [{text: JSON.stringify(Object.assign({}, NIGHT, BEEP))}];
        type('aside textarea', 'and beep');
        await submit('aside form');
        expect(studio.projectId).toBe(id);
        expect(studio.connections.map(c => c.portId).slice(0, 2)).toEqual(jacks);
        expect(said()[2]).toBe('and beep');
        expect(said()[3]).toMatch(/^It beeps too now\.Now plug the Buzzer into D\d\.$/);
        press('Undo this change');
        expect(studio.connections).toHaveLength(2);
        expect(root.textContent).not.toContain('Undo this change');
    });

    test('adding Cloud says where to connect it', async () => {
        await builtByAi();
        answers = [{text: JSON.stringify({
            say: 'Your phone gets a message.',
            parts: NIGHT.parts.concat({id: 'cloud1', part: 'cloud'}),
            program: NIGHT.program.concat({do: 'cloud_alert', part: 'cloud1', text: 'Dark!'})
        })}];
        type('aside textarea', 'tell my phone');
        await submit('aside form');
        expect(said().pop()).toBe('Your phone gets a message.Next, click Cloud at the top. There you connect the board to your WiFi and your phone.');
    });

    test('the AI answers only after "I am 18 or older"', async () => {
        const sent = [];
        global.fetch = (url, options) => {
            const body = options ? JSON.parse(options.body) : null;
            sent.push(body);
            const said = !body ? {ready: true, adult: false, left: 20} : body.adult ? {ready: true, adult: true, left: 20} : {text: JSON.stringify(NIGHT)};
            return Promise.resolve({ok: true, json: () => Promise.resolve(said)});
        };
        await open();
        type('#tb-wish', 'Beep when something is close');
        await submit('section form');
        expect(studio.connections.map(c => c.moduleId)).toEqual(['ultra', 'buzzer']);
        expect(sent.filter(Boolean)).toEqual([]);

        act(() => studio.setChatOpen(true));
        expect(root.querySelector('aside textarea')).toBe(null);
        act(() => root.querySelector('aside [data-adults-only] button').dispatchEvent(new MouseEvent('click', {bubbles: true})));
        await settle();
        expect(sent.filter(Boolean)).toEqual([{adult: true}]);
        expect(root.querySelector('aside textarea')).not.toBe(null);
        expect(root.querySelector('[data-adults-only]')).toBe(null);
        type('aside textarea', 'a light for the night');
        await submit('aside form');
        expect(said().pop()).toContain(NIGHT.say);
    });

    test('an answer in the chat changes nothing, nor does trouble', async () => {
        await builtByAi();
        const {program} = studio;
        answers = [{text: '{"can": false, "say": "Cover the sensor."}'}, {code: 'limit'}];
        press('How does it work?');
        await settle();
        type('aside textarea', 'make it blink');
        await submit('aside form');
        expect(said().slice(2, 5)).toEqual(['How does it work?', 'Cover the sensor.', 'make it blink']);
        expect(said()[5]).toContain('no answers left');
        expect(studio.program).toBe(program);
    });

    test('what the student changes while the AI thinks is kept', async () => {
        await builtByAi();
        let answer;
        global.fetch = () => Promise.resolve({ok: true, json: () => new Promise(resolve => {
            answer = resolve;
        })});
        type('aside textarea', 'and beep');
        await submit('aside form');
        expect(root.textContent).toContain('Thinking…');
        act(() => studio.deleteBlock(studio.program[1].uid));
        const {program} = studio;
        answer({text: JSON.stringify(Object.assign({}, NIGHT, BEEP))});
        await settle();
        expect(studio.program).toBe(program);
        expect(said().pop()).toContain('You changed the project while I was thinking');
    });

    test('an answer for a project that is not open any more is dropped', async () => {
        await builtByAi();
        let answer;
        global.fetch = () => Promise.resolve({ok: true, json: () => new Promise(resolve => {
            answer = resolve;
        })});
        type('aside textarea', 'and beep');
        await submit('aside form');
        act(() => studio.newProject());
        answer({text: JSON.stringify(Object.assign({}, NIGHT, BEEP))});
        await settle();
        expect(studio.connections).toEqual([]);
        expect(studio.chat).toEqual([]);
    });

    test('the chat can be closed and opened again', async () => {
        await builtByAi();
        press('Close the AI chat');
        expect(root.querySelector('aside')).toBe(null);
        press('AI chat');
        expect(said()).toHaveLength(2);
    });

    test('the relay comes with a warning', async () => {
        await open();
        type('#tb-wish', 'water my plant when the soil is dry');
        await submit('section form');
        expect(root.querySelector('[data-wish]').textContent).toContain('never for a wall socket');
    });
});
