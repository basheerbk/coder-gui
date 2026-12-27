// The door between Studio and MediaPipe: Studio's build is too old to read this kind of file itself.
import {HandLandmarker, ImageEmbedder, ObjectDetector, PoseLandmarker} from './vision.js';

self.tbVision = {HandLandmarker, ImageEmbedder, ObjectDetector, PoseLandmarker};
