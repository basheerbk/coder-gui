import ReactDOM from 'react-dom';

const rootElement = () => document.getElementById('root');

/**
 * The live website's pages arrive with their text already in them (tools/site-html.js). Then React takes that
 * over instead of drawing it again; on a developer's computer the page starts empty.
 * @param {ReactElement} app the page.
 */
const mount = app => {
    const root = rootElement();
    if (root.firstElementChild) {
        ReactDOM.hydrate(app, root);
    } else {
        ReactDOM.render(app, root);
    }
};

export {mount as default, rootElement};
