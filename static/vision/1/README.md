What the Edge AI camera needs, loaded only when someone picks Camera (src/lib/vision/eye.js).

| File | What it is | SHA-256 |
|---|---|---|
| vision.js, wasm.js, wasm.bin | MediaPipe tasks-vision 0.10.21 from npm (vision_bundle.mjs, wasm/vision_wasm_internal.*) | see SHA256SUMS |
| model.bin | mobilenet_v3_small image embedder (float32) from storage.googleapis.com/mediapipe-models | see SHA256SUMS |

Both are by Google, Apache License 2.0 (LICENSE.txt), unchanged apart from their names. The names end in .bin so that the
server compresses them.

**Stay on 0.10.21.** Newer versions (seen in 1.5.0) send usage data to Google, and we promise that nothing leaves the
computer.

Another version or model gets a new folder (2, 3, ...), a new store name in eye.js and a new signature in aiKinds.js:
examples made with one model mean nothing to another.
