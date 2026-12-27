import {useEffect, useRef} from 'react';

import studioBoard from '../domain/board';
import {createLineSplitter} from '../domain/cloudProgress';

const RESTART_MS = 600;

const loadMonitor = () => import('../../lib/web-serial/serial-monitor');
const loadUploadState = () => import('../../lib/web-serial/upload-state');

/**
 * Hears every line the board prints while active. The serial monitor stops for uploads and when Board messages closes,
 * so this starts it again.
 * @param {boolean} options.active the board is connected and somebody wants its lines
 * @param {Function} options.onLine gets each line
 */
const useBoardLines = ({active, onLine}) => {
    const callback = useRef(onLine);
    callback.current = onLine;
    useEffect(() => {
        if (!active) {
            return undefined;
        }
        let stopped = false;
        let removeListener = null;
        let onStop = null;
        let timer = null;
        const start = async () => {
            try {
                const [mon, uploadState] = await Promise.all([loadMonitor(), loadUploadState()]);
                if (stopped || uploadState.isUploadInProgress() || mon.isSerialMonitoring()) {
                    return;
                }
                await mon.startSerialMonitor(studioBoard.baud);
            } catch (err) {
                // Port busy or unplugged: the page offers to connect again.
            }
        };
        loadMonitor().then(mon => {
            if (stopped) {
                return;
            }
            const decoder = new TextDecoder();
            const split = createLineSplitter(line => callback.current(line));
            removeListener = mon.addSerialDataListener(bytes => split(decoder.decode(bytes, {stream: true})));
            onStop = () => {
                clearTimeout(timer);
                timer = setTimeout(start, RESTART_MS);
            };
            mon.webSerialMonitorEvents.addEventListener(mon.MONITOR_STOP, onStop);
            start();
        }).catch(() => {});
        return () => {
            stopped = true;
            clearTimeout(timer);
            if (removeListener) {
                removeListener();
            }
            loadMonitor().then(mon => {
                if (onStop) {
                    mon.webSerialMonitorEvents.removeEventListener(mon.MONITOR_STOP, onStop);
                }
            }).catch(() => {});
        };
    }, [active]);
};

export default useBoardLines;
