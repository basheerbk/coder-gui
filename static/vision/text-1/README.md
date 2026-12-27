What the Edge AI camera needs to read words, loaded only when someone picks Text (src/lib/vision/eye.js).

| File | What it is |
|---|---|
| tesseract.js, worker.js | tesseract.js 7.0.0 from npm (dist/tesseract.esm.min.js, dist/worker.min.js) |
| core.js | tesseract.js-core 7.0.0 from npm (tesseract-core-simd-lstm.wasm.js) |
| eng.traineddata | English, from npm @tesseract.js-data/eng (4.0.0_best_int); still packed, but without .gz in its name |
| start.js | Ours: hands the library to Studio |

Apache License 2.0 (LICENSE.txt), unchanged apart from their names. Fingerprints are in SHA256SUMS.

The live server refuses files that end in .gz (services/site/deploy/nginx-site.conf). The reader sees by the first two
bytes that eng.traineddata is packed, and unpacks it itself.

Another version gets a new folder (text-2, ...).
