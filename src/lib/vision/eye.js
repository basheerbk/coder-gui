import {pictureFeatures} from './picture';

/**
 * Turns camera pictures into numbers, on this computer. Its files come from our own site, once: they are kept in the
 * browser's store, so the next visit starts without a download. The page's security rules allow no other address.
 */
const BASE = '/static/vision/1';
const STORE = 'tb-vision-1';
const FILES = [{name: 'wasm.bin', size: 9574032}, {name: 'model.bin', size: 4117670}];
const TOTAL = FILES.reduce((sum, file) => sum + file.size, 0);
// The model looks at 224 x 224 dots.
const SIDE = 224;
const COLOUR_SIDE = 32;

const openStore = async () => {
    try {
        const names = await caches.keys();
        await Promise.all(names.filter(n => n.indexOf('tb-vision-') === 0 && n !== STORE).map(n => caches.delete(n)));
        return await caches.open(STORE);
    } catch (err) {
        // Some private windows have no store: then it is a download each time.
        return null;
    }
};

const loadError = () => Object.assign(new Error('The camera AI did not load.'), {name: 'LoadError'});

/** One file, from the store or from our site. A file that is cut short is never kept. */
const getFile = async (store, {name, size}, onBytes) => {
    const url = `${BASE}/${name}`;
    const kept = store && await store.match(url);
    if (kept) {
        const bytes = new Uint8Array(await kept.arrayBuffer());
        if (bytes.length === size) {
            onBytes(size);
            return bytes;
        }
    }
    let response;
    try {
        response = await fetch(url);
    } catch (err) {
        throw loadError();
    }
    if (!response.ok || !response.body) {
        throw loadError();
    }
    const bytes = new Uint8Array(size);
    let at = 0;
    const reader = response.body.getReader();
    for (;;) {
        const {done, value} = await reader.read().catch(() => {
            throw loadError();
        });
        if (done) {
            break;
        }
        if (at + value.length > size) {
            throw loadError();
        }
        bytes.set(value, at);
        at += value.length;
        onBytes(at);
    }
    if (at !== size) {
        throw loadError();
    }
    if (store) {
        // A full disk must not stop the camera.
        await store.put(url, new Response(bytes, {headers: {'Content-Type': 'application/octet-stream'}})).catch(() => {});
    }
    return bytes;
};

const loadScript = () => new Promise((resolve, reject) => {
    if (window.tbImageEmbedder) {
        resolve(window.tbImageEmbedder);
        return;
    }
    const script = document.createElement('script');
    script.type = 'module';
    script.src = `${BASE}/start.js`;
    script.onload = () => (window.tbImageEmbedder ? resolve(window.tbImageEmbedder) : reject(loadError()));
    script.onerror = () => {
        script.remove();
        reject(loadError());
    };
    document.head.appendChild(script);
});

const canvasOf = side => {
    const canvas = document.createElement('canvas');
    canvas.width = side;
    canvas.height = side;
    return canvas;
};

const build = async onProgress => {
    const store = await openStore();
    const got = FILES.map(() => 0);
    const [ImageEmbedder, wasm, model] = await Promise.all([loadScript()].concat(FILES.map((file, i) =>
        getFile(store, file, bytes => {
            got[i] = bytes;
            onProgress(Math.round((100 * got.reduce((a, b) => a + b, 0)) / TOTAL));
        }))));
    // MediaPipe takes the program from here instead of fetching it.
    window.Module = {wasmBinary: wasm};
    const embedder = await ImageEmbedder.createFromOptions(
        {wasmLoaderPath: `${BASE}/wasm.js`, wasmBinaryPath: `${BASE}/wasm.bin`},
        {baseOptions: {modelAssetBuffer: model, delegate: 'CPU'}, runningMode: 'IMAGE', l2Normalize: true}
    );
    const picture = canvasOf(SIDE);
    const small = canvasOf(COLOUR_SIDE);
    const big = picture.getContext('2d', {willReadFrequently: true});
    const little = small.getContext('2d', {willReadFrequently: true});
    return {
        /**
         * @param {HTMLVideoElement} video a playing camera; the square in its middle counts, as in the preview
         * @returns {Array<number>|null} 64 numbers, or null while there is no picture yet
         */
        look: video => {
            const side = Math.min(video.videoWidth, video.videoHeight);
            if (!side || video.readyState < 2) {
                return null;
            }
            big.drawImage(video, (video.videoWidth - side) / 2, (video.videoHeight - side) / 2, side, side, 0, 0, SIDE, SIDE);
            little.drawImage(picture, 0, 0, COLOUR_SIDE, COLOUR_SIDE);
            const [{floatEmbedding}] = embedder.embed(picture).embeddings;
            return pictureFeatures(floatEmbedding, little.getImageData(0, 0, COLOUR_SIDE, COLOUR_SIDE).data);
        }
    };
};

let eye = null;

/**
 * @param {Function} onProgress gets 0-100 while the files come in
 * @returns {Promise<{look: Function}>} the same one for the whole visit
 */
const openEye = onProgress => {
    if (!eye) {
        eye = build(onProgress).catch(err => {
            eye = null;
            throw err.name === 'LoadError' ? err : Object.assign(loadError(), {cause: err});
        });
    }
    return eye;
};

export {openEye};
