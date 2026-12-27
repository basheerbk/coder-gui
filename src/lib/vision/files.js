/**
 * The camera AI's files come from our own site, once: they are kept in the browser's store, so the next visit starts
 * without a download. The page's security rules allow no other address.
 */
const BASE = '/static/vision/1';
const STORE = 'tb-vision-1';

const loadError = () => Object.assign(new Error('The camera AI did not load.'), {name: 'LoadError'});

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

/**
 * @param {Array<{name: string, size: number}>} files what to get
 * @param {Function} onProgress gets 0-100 while they come in
 * @returns {Promise<Array<Uint8Array>>} their bytes, in the same order
 */
const getFiles = async (files, onProgress) => {
    const store = await openStore();
    const total = files.reduce((sum, file) => sum + file.size, 0);
    const got = files.map(() => 0);
    return Promise.all(files.map((file, i) => getFile(store, file, bytes => {
        got[i] = bytes;
        onProgress(Math.round((100 * got.reduce((a, b) => a + b, 0)) / total));
    })));
};

/** Loads a start.js, which leaves its library in window[key]. */
const loadLibrary = (src, key) => new Promise((resolve, reject) => {
    if (window[key]) {
        resolve(window[key]);
        return;
    }
    const script = document.createElement('script');
    script.type = 'module';
    script.src = src;
    script.onload = () => (window[key] ? resolve(window[key]) : reject(loadError()));
    script.onerror = () => {
        script.remove();
        reject(loadError());
    };
    document.head.appendChild(script);
});

export {BASE, getFiles, loadError, loadLibrary};
