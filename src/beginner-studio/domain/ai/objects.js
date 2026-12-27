/** What the object finder knows. `id` is the model's own name; the first ones are what lies around at home or in class. */
const NAMES = {
    'cell phone': 'Phone',
    'tv': 'Screen',
    'dining table': 'Table',
    'potted plant': 'Plant',
    'couch': 'Sofa',
    'motorcycle': 'Motorbike',
    'airplane': 'Aeroplane',
    'sports ball': 'Ball',
    'remote': 'Remote control',
    'mouse': 'Computer mouse'
};

const COMMON = [
    'cup', 'bottle', 'cell phone', 'person', 'book', 'banana', 'apple', 'scissors', 'teddy bear', 'clock', 'spoon', 'cat',
    'dog', 'laptop', 'backpack', 'chair'
];

const MORE = [
    'airplane', 'baseball bat', 'baseball glove', 'bear', 'bed', 'bench', 'bicycle', 'bird', 'boat', 'bowl', 'broccoli', 'bus',
    'cake', 'car', 'carrot', 'couch', 'cow', 'dining table', 'donut', 'elephant', 'fire hydrant', 'fork', 'frisbee', 'giraffe',
    'hair drier', 'handbag', 'horse', 'hot dog', 'keyboard', 'kite', 'knife', 'microwave', 'motorcycle', 'mouse', 'orange',
    'oven', 'parking meter', 'pizza', 'potted plant', 'refrigerator', 'remote', 'sandwich', 'sheep', 'sink', 'skateboard', 'skis',
    'snowboard', 'sports ball', 'stop sign', 'suitcase', 'surfboard', 'tennis racket', 'tie', 'toaster', 'toilet', 'toothbrush',
    'traffic light', 'train', 'truck', 'tv', 'umbrella', 'vase', 'wine glass', 'zebra'
];

const named = id => ({id, name: NAMES[id] || `${id[0].toUpperCase()}${id.slice(1)}`});

const OBJECTS = COMMON.concat(MORE).map(named);

export {COMMON, OBJECTS};
