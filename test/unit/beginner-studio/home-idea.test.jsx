import React from 'react';
import ReactDOM from 'react-dom';
import {act} from 'react-dom/test-utils';

import {StudioProvider, useStudio} from '../../../src/beginner-studio/context/StudioContext.jsx';
import {UploadProvider} from '../../../src/beginner-studio/context/UploadContext.jsx';
import useHomeIdea from '../../../src/beginner-studio/hooks/useHomeIdea';
import {keepIdea} from '../../../src/lib/home-idea';

jest.mock('../../../src/beginner-studio/domain/sound', () => ({
    playConnect: () => {},
    playDisconnect: () => {},
    playTick: () => {}
}));

let data;
let root;
let studio;
const Page = () => {
    studio = useStudio();
    useHomeIdea();
    return null;
};
const open = () => act(() => {
    ReactDOM.render(<StudioProvider user={{email: 'maker@example.org'}}><UploadProvider><Page /></UploadProvider></StudioProvider>, root);
});
const parts = () => studio.connections.map(c => c.moduleId).sort();

beforeEach(() => {
    data = {};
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
    root = document.createElement('div');
});

afterEach(() => {
    ReactDOM.unmountComponentAtNode(root);
});

describe('An idea from the home page', () => {
    test('typed words open as a project, once', () => {
        keepIdea({wish: 'Turn on a light when it gets dark'});
        open();
        expect(parts()).toEqual(['ldr', 'led']);
        expect(studio.wish.say).toContain('dark');
        expect(data['tb-home-idea']).toBe(undefined);
    });

    test('a project card opens that ready-made project', () => {
        keepIdea({template: 'smart-dustbin'});
        open();
        expect(parts()).toEqual(['servo', 'ultra']);
    });

    test('without one, or with nonsense, Studio opens as always', () => {
        open();
        expect(parts()).toEqual([]);
        ReactDOM.unmountComponentAtNode(root);
        keepIdea({wish: 'qwerty'});
        open();
        expect(parts()).toEqual([]);
    });
});
