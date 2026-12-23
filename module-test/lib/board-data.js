// Exported once from the old studio source; the kit is now the source of truth, so edit by hand.

export const JACK = {
    "w": 30,
    "h": 36
};

export const CARD = {
    "w": 112,
    "h": 38
};

export const STUB = 56;

export const SLAB_T = 7;

export const PCB_H = 1.6;

export const JACK_H = 16;

export const THEMES = {
    "dark": {
        "canvas": "#0d1117",
        "panel": "#1f2937",
        "text": "#f9fafb",
        "analog": "#10b981",
        "digital": "#3b82f6"
    },
    "light": {
        "canvas": "#e8eef5",
        "panel": "#ffffff",
        "text": "#111827",
        "analog": "#10b981",
        "digital": "#3b82f6"
    }
};

export const MODULES = [
    {
        "id": "btn",
        "name": "Push Button",
        "color": "#3b82f6",
        "category": "input",
        "dir": "in"
    },
    {
        "id": "pot",
        "name": "Potentiometer",
        "color": "#8b5cf6",
        "category": "input",
        "dir": "in"
    },
    {
        "id": "led",
        "name": "LED",
        "color": "#8b5cf6",
        "category": "output",
        "dir": "out"
    },
    {
        "id": "relay",
        "name": "Relay Module",
        "color": "#f59e0b",
        "category": "output",
        "dir": "out"
    },
    {
        "id": "servo",
        "name": "Servo Motor",
        "color": "#3b82f6",
        "category": "output",
        "dir": "out"
    },
    {
        "id": "l293d",
        "name": "L293D Motor Driver",
        "color": "#9ca3af",
        "category": "output",
        "dir": "out"
    },
    {
        "id": "relay4",
        "name": "4-Channel Relay",
        "color": "#f59e0b",
        "category": "output",
        "dir": "out"
    },
    {
        "id": "stepper",
        "name": "Stepper Motor",
        "color": "#9ca3af",
        "category": "output",
        "dir": "out"
    },
    {
        "id": "oled",
        "name": "OLED Screen",
        "color": "#06b6d4",
        "category": "output",
        "dir": "out"
    },
    {
        "id": "mq2",
        "name": "MQ-2 Gas Sensor",
        "color": "#6b7280",
        "category": "sensor",
        "dir": "in"
    },
    {
        "id": "mic",
        "name": "Microphone",
        "color": "#f59e0b",
        "category": "sensor",
        "dir": "in"
    },
    {
        "id": "pulse",
        "name": "Heartbeat HW-605",
        "color": "#ef4444",
        "category": "sensor",
        "dir": "in"
    },
    {
        "id": "soil",
        "name": "Capacitive Soil Moisture",
        "color": "#10b981",
        "category": "sensor",
        "dir": "in"
    },
    {
        "id": "dht",
        "name": "DHT11 Temp & Humid",
        "color": "#f59e0b",
        "category": "sensor",
        "dir": "in"
    },
    {
        "id": "ultra",
        "name": "HC-SR04 Ultrasonic",
        "color": "#06b6d4",
        "category": "sensor",
        "dir": "in"
    },
    {
        "id": "rfid",
        "name": "RFID RC522",
        "color": "#8b5cf6",
        "category": "sensor",
        "dir": "in"
    },
    {
        "id": "ble",
        "name": "Bluetooth (BLE)",
        "color": "#06b6d4",
        "category": "output",
        "dir": "out"
    },
    {
        "id": "hc05",
        "name": "HC-05 Bluetooth",
        "color": "#06b6d4",
        "category": "output",
        "dir": "out"
    },
    {
        "id": "ir",
        "name": "IR Sensor",
        "color": "#ef4444",
        "category": "sensor",
        "dir": "in"
    },
    {
        "id": "ldr",
        "name": "LDR Sensor",
        "color": "#f59e0b",
        "category": "sensor",
        "dir": "in"
    },
    {
        "id": "flame",
        "name": "Flame Sensor",
        "color": "#f97316",
        "category": "sensor",
        "dir": "in"
    },
    {
        "id": "water",
        "name": "Water Level Sensor",
        "color": "#06b6d4",
        "category": "sensor",
        "dir": "in"
    },
    {
        "id": "tsop",
        "name": "TSOP",
        "color": "#6b7280",
        "category": "sensor",
        "dir": "in"
    },
    {
        "id": "irline",
        "name": "IR Line Sensor Array",
        "color": "#374151",
        "category": "sensor",
        "dir": "in"
    },
    {
        "id": "mpu6050",
        "name": "MPU6050 Motion Sensor",
        "color": "#3b82f6",
        "category": "sensor",
        "dir": "in"
    },
    {
        "id": "pir",
        "name": "PIR Motion Sensor",
        "color": "#10b981",
        "category": "sensor",
        "dir": "in"
    },
    {
        "id": "reed",
        "name": "Reed Switch",
        "color": "#9ca3af",
        "category": "sensor",
        "dir": "in"
    },
    {
        "id": "lcd",
        "name": "LCD 16x2 (I2C)",
        "color": "#10b981",
        "category": "output",
        "dir": "out"
    },
    {
        "id": "rgb",
        "name": "RGB Light (NeoPixel)",
        "color": "#8b5cf6",
        "category": "output",
        "dir": "out"
    },
    {
        "id": "strip",
        "name": "NeoPixel Bar (10 LEDs)",
        "color": "#ec4899",
        "category": "output",
        "dir": "out"
    },
    {
        "id": "matrix",
        "name": "NeoPixel Matrix 8x8",
        "color": "#ef4444",
        "category": "output",
        "dir": "out"
    },
    {
        "id": "drv8833",
        "name": "Motor Driver DRV8833",
        "color": "#dc2626",
        "category": "output",
        "dir": "out"
    },
    {
        "id": "bomotor",
        "name": "BO Motor with Wheel",
        "color": "#eab308",
        "category": "output",
        "dir": "out"
    },
    {
        "id": "buzzer",
        "name": "Buzzer",
        "color": "#374151",
        "category": "output",
        "dir": "out"
    },
    {
        "id": "i2samp",
        "name": "I2S Amp + Speaker",
        "color": "#7c3aed",
        "category": "output",
        "dir": "out"
    },
    {
        "id": "pump",
        "name": "Water Pump",
        "color": "#0ea5e9",
        "category": "output",
        "dir": "out"
    },
    {
        "id": "solenoid",
        "name": "Solenoid Lock",
        "color": "#9ca3af",
        "category": "output",
        "dir": "out"
    }
];

export const TEXTURES = {
    "card-relay-dark": {
        "file": "assets/svg/card-relay-dark.svg",
        "w": 112,
        "h": 38,
        "ppu": 6,
        "base": "#1f2937",
        "kind": "card"
    },
    "card-servo-dark": {
        "file": "assets/svg/card-servo-dark.svg",
        "w": 112,
        "h": 38,
        "ppu": 6,
        "base": "#1f2937",
        "kind": "card"
    },
    "card-l293d-dark": {
        "file": "assets/svg/card-l293d-dark.svg",
        "w": 112,
        "h": 38,
        "ppu": 6,
        "base": "#1f2937",
        "kind": "card"
    },
    "card-relay4-dark": {
        "file": "assets/svg/card-relay4-dark.svg",
        "w": 112,
        "h": 38,
        "ppu": 6,
        "base": "#1f2937",
        "kind": "card"
    },
    "card-stepper-dark": {
        "file": "assets/svg/card-stepper-dark.svg",
        "w": 112,
        "h": 38,
        "ppu": 6,
        "base": "#1f2937",
        "kind": "card"
    },
    "card-oled-dark": {
        "file": "assets/svg/card-oled-dark.svg",
        "w": 112,
        "h": 38,
        "ppu": 6,
        "base": "#1f2937",
        "kind": "card"
    },
    "card-ble-dark": {
        "file": "assets/svg/card-ble-dark.svg",
        "w": 112,
        "h": 38,
        "ppu": 6,
        "base": "#1f2937",
        "kind": "card"
    },
    "card-hc05-dark": {
        "file": "assets/svg/card-hc05-dark.svg",
        "w": 112,
        "h": 38,
        "ppu": 6,
        "base": "#1f2937",
        "kind": "card"
    },
    "card-relay-light": {
        "file": "assets/svg/card-relay-light.svg",
        "w": 112,
        "h": 38,
        "ppu": 6,
        "base": "#ffffff",
        "kind": "card"
    },
    "card-servo-light": {
        "file": "assets/svg/card-servo-light.svg",
        "w": 112,
        "h": 38,
        "ppu": 6,
        "base": "#ffffff",
        "kind": "card"
    },
    "card-l293d-light": {
        "file": "assets/svg/card-l293d-light.svg",
        "w": 112,
        "h": 38,
        "ppu": 6,
        "base": "#ffffff",
        "kind": "card"
    },
    "card-relay4-light": {
        "file": "assets/svg/card-relay4-light.svg",
        "w": 112,
        "h": 38,
        "ppu": 6,
        "base": "#ffffff",
        "kind": "card"
    },
    "card-stepper-light": {
        "file": "assets/svg/card-stepper-light.svg",
        "w": 112,
        "h": 38,
        "ppu": 6,
        "base": "#ffffff",
        "kind": "card"
    },
    "card-oled-light": {
        "file": "assets/svg/card-oled-light.svg",
        "w": 112,
        "h": 38,
        "ppu": 6,
        "base": "#ffffff",
        "kind": "card"
    },
    "card-ble-light": {
        "file": "assets/svg/card-ble-light.svg",
        "w": 112,
        "h": 38,
        "ppu": 6,
        "base": "#ffffff",
        "kind": "card"
    },
    "card-hc05-light": {
        "file": "assets/svg/card-hc05-light.svg",
        "w": 112,
        "h": 38,
        "ppu": 6,
        "base": "#ffffff",
        "kind": "card"
    }
};
