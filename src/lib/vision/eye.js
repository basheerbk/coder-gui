import {findColour} from './colour';
import {BASE, getFiles, loadError, loadLibrary} from './files';
import {findLetters} from './letters';
import {pictureFeatures} from './picture';
import {bodyFeatures, boxAround, handFeatures} from './points';
import {findShape} from './shape';
import {findWord} from './words';

/**
 * What the camera can look for, on this computer. An eye's see(video, wanted) gives null while there is no new picture,
 * or what it saw:
 *   f       the numbers the AI compares (hand, body, any); null when there is no hand or nobody
 *   points  the hand's or body's points
 *   id      the wanted thing it found (colour, shape, objects, text); null when there is none
 *   box     where it is. Places are parts of the picture, 0-1 from the top left.
 */
const WASM = {name: 'wasm.bin', size: 9574032};
const MODELS = {
    any: {name: 'model.bin', size: 4117670},
    hand: {name: 'hand.bin', size: 7819105},
    body: {name: 'body.bin', size: 5777746},
    objects: {name: 'objects.bin', size: 4602795}
};
const TEXT = '/static/vision/text-1';
// The picture AI looks at 224 x 224 dots.
const SIDE = 224;
const COLOUR_SIDE = 32;
// Surer than this that it is the thing.
const MIN_OBJECT = 0.45;

const canvasOf = (width, height) => {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    return {canvas, pen: canvas.getContext('2d', {willReadFrequently: true})};
};

const hasPicture = video => video.videoWidth > 0 && video.videoHeight > 0 && video.readyState >= 2;

/** Draws the whole picture `width` dots wide. */
const wholePicture = width => {
    const {canvas, pen} = canvasOf(width, Math.round(0.75 * width));
    return video => {
        const height = Math.round((width * video.videoHeight) / video.videoWidth);
        if (canvas.height !== height) {
            canvas.height = height;
        }
        pen.drawImage(video, 0, 0, width, height);
        return {canvas, pen, width, height, ratio: width / height};
    };
};

// MediaPipe takes its program from window.Module, once for each eye.
const buildTask = async (look, taskName, options, onProgress) => {
    const [vision, [wasm, model]] = await Promise.all([
        loadLibrary(`${BASE}/start.js`, 'tbVision'),
        getFiles([WASM, MODELS[look]], onProgress)
    ]);
    window.Module = {wasmBinary: wasm};
    return vision[taskName].createFromOptions(
        {wasmLoaderPath: `${BASE}/wasm.js`, wasmBinaryPath: `${BASE}/wasm.bin`},
        Object.assign({baseOptions: {modelAssetBuffer: model, delegate: 'CPU'}, runningMode: 'VIDEO'}, options)
    );
};

const buildAny = async onProgress => {
    const task = await buildTask('any', 'ImageEmbedder', {runningMode: 'IMAGE', l2Normalize: true}, onProgress);
    const big = canvasOf(SIDE, SIDE);
    const small = canvasOf(COLOUR_SIDE, COLOUR_SIDE);
    return video => {
        // The square in the middle counts, as in the preview.
        const side = Math.min(video.videoWidth, video.videoHeight);
        big.pen.drawImage(video, (video.videoWidth - side) / 2, (video.videoHeight - side) / 2, side, side, 0, 0, SIDE, SIDE);
        small.pen.drawImage(big.canvas, 0, 0, COLOUR_SIDE, COLOUR_SIDE);
        const [{floatEmbedding}] = task.embed(big.canvas).embeddings;
        return {f: pictureFeatures(floatEmbedding, small.pen.getImageData(0, 0, COLOUR_SIDE, COLOUR_SIDE).data)};
    };
};

const buildPoints = (look, taskName, options, featuresOf, boxOf) => async onProgress => {
    const task = await buildTask(look, taskName, options, onProgress);
    const draw = wholePicture(480);
    return video => {
        const {canvas, ratio} = draw(video);
        const points = task.detectForVideo(canvas, performance.now()).landmarks[0];
        return points ? {f: featuresOf(points, ratio), points, box: boxOf(points)} : {f: null};
    };
};

// Where someone is: the head and shoulders, which are nearly always in the picture.
const bodyBox = points => boxAround([points[0], points[11], points[12]]);

const buildObjects = async onProgress => {
    const task = await buildTask('objects', 'ObjectDetector', {scoreThreshold: MIN_OBJECT, maxResults: 12}, onProgress);
    const draw = wholePicture(480);
    return (video, wanted) => {
        const {canvas, width, height} = draw(video);
        const found = task.detectForVideo(canvas, performance.now()).detections
            .map(d => ({id: d.categories[0].categoryName, sure: d.categories[0].score, at: d.boundingBox}))
            .filter(d => wanted.some(t => t.id === d.id))
            .sort((a, b) => b.sure - a.sure)[0];
        if (!found) {
            return {id: null};
        }
        const {originX, originY, width: w, height: h} = found.at;
        return {id: found.id, box: {x: originX / width, y: originY / height, w: w / width, h: h / height}};
    };
};

const buildFinder = (find, width) => () => {
    const draw = wholePicture(width);
    return Promise.resolve((video, wanted) => {
        const {pen, height} = draw(video);
        return find(pen.getImageData(0, 0, width, height).data, width, height, wanted.map(t => t.id)) || {id: null};
    });
};

const buildText = async onProgress => {
    const reader = await loadLibrary(`${TEXT}/start.js`, 'tbTextReader');
    // The library has many addresses of its own; every one is ours here. It keeps the language in the browser's store.
    const worker = await reader.createWorker('eng', 1, {
        workerPath: `${TEXT}/worker.js`,
        corePath: `${window.location.origin}${TEXT}/core.js`,
        langPath: `${window.location.origin}${TEXT}`,
        workerBlobURL: false,
        // It is packed, but under a plain name: the live server refuses .gz files.
        gzip: false,
        logger: ({status, progress}) => {
            if (/^loading/.test(status)) {
                onProgress(Math.round((/language/.test(status) ? 60 : 0) + (40 * (progress || 0))));
            }
        }
    }).catch(() => {
        throw loadError();
    });
    // 11: words anywhere in the picture.
    await worker.setParameters({tessedit_pageseg_mode: '11', user_defined_dpi: '96'});
    const draw = wholePicture(640);
    const clean = canvasOf(1, 1);
    const crop = canvasOf(1, 1);
    // Dark letters on light paper and light ones on dark (a stop sign), in turn.
    const read = [[], []];
    let turn = 0;
    let busy = false;
    let news = false;
    const readWords = async video => {
        const {pen, width, height} = draw(video);
        const found = findLetters(pen.getImageData(0, 0, width, height).data, width, height, turn ? -1 : 1);
        const words = [];
        if (found) {
            const {dots, box, zoom} = found;
            clean.canvas.width = width;
            clean.canvas.height = height;
            clean.pen.putImageData(new ImageData(dots, width, height), 0, 0);
            crop.canvas.width = Math.round(box.w * zoom);
            crop.canvas.height = Math.round(box.h * zoom);
            crop.pen.imageSmoothingQuality = 'high';
            crop.pen.drawImage(clean.canvas, box.x, box.y, box.w, box.h, 0, 0, crop.canvas.width, crop.canvas.height);
            const {data} = await worker.recognize(crop.canvas, {}, {text: false, blocks: true});
            (data.blocks || []).forEach(b => b.paragraphs.forEach(p => p.lines.forEach(l => l.words.forEach(w => words.push({
                text: w.text,
                sure: w.confidence,
                box: {
                    x: (box.x + (w.bbox.x0 / zoom)) / width,
                    y: (box.y + (w.bbox.y0 / zoom)) / height,
                    w: (w.bbox.x1 - w.bbox.x0) / zoom / width,
                    h: (w.bbox.y1 - w.bbox.y0) / zoom / height
                }
            })))));
        }
        read[turn] = words;
        turn = 1 - turn;
        news = true;
    };
    return (video, wanted) => {
        if (!busy) {
            busy = true;
            const done = () => {
                busy = false;
            };
            readWords(video).then(done, done);
        }
        // Reading takes a moment, so an answer belongs to the picture before.
        if (!news) {
            return null;
        }
        news = false;
        return findWord(read[0], wanted) || findWord(read[1], wanted) || {id: null};
    };
};

const BUILDERS = {
    any: buildAny,
    hand: buildPoints('hand', 'HandLandmarker', {numHands: 1}, handFeatures, boxAround),
    body: buildPoints('body', 'PoseLandmarker', {numPoses: 1}, bodyFeatures, bodyBox),
    colour: buildFinder(findColour, 96),
    shape: buildFinder(findShape, 200),
    objects: buildObjects,
    text: buildText
};

const eyes = {};
// One at a time: they all pass their program through window.Module.
let last = Promise.resolve();

/**
 * @param {string} look what to look for: any | hand | body | colour | shape | objects | text
 * @param {Function} onProgress gets 0-100 while the files come in
 * @returns {Promise<{see: Function}>} the same one for the whole visit
 */
const openEye = (look, onProgress) => {
    if (!eyes[look]) {
        const mine = last.then(() => BUILDERS[look](onProgress)).then(see => ({
            see: (video, wanted) => (hasPicture(video) ? see(video, wanted) : null)
        }));
        last = mine.catch(() => {});
        eyes[look] = mine.catch(err => {
            delete eyes[look];
            throw err.name === 'LoadError' ? err : Object.assign(loadError(), {cause: err});
        });
    }
    return eyes[look];
};

export {openEye};
