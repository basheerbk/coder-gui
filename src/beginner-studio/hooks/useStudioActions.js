import {useCallback} from 'react';

import {clearOffset, spreadConnections} from '../components/build/ModuleArt.jsx';

import {cleanAi} from '../domain/ai/aiState';
import {MICROPYTHON} from '../domain/boardLanguage';
import {activeBoard, boardById, setActiveBoard} from '../domain/boards';
import {cloudAddProblem, hasCloud} from '../domain/cloud';
import {buildSensorOptions, buildValueOptions, defaultIfParams, ifParamsFor} from '../domain/condition';
import {uid} from '../domain/ids';
import {moduleById} from '../domain/modules';
import {canRepeat, nextCopyNo, partName} from '../domain/partCopies';
import {
    builtInPort,
    cloudOffHint,
    compatibilityHint,
    fitsWithCloud,
    isPortCompatible,
    portById
} from '../domain/ports';
import {COMING_SOON, comingSoonPart, micropythonGaps} from '../domain/pycodegen';
import {SILENT_READS} from '../domain/sensorReads';
import {playConnect, playDisconnect, playTick} from '../domain/sound';
import {moveToBoard, rememberBoard} from '../domain/switchBoard';
import {templateById} from '../domain/templates';
import {persistTheme} from '../domain/tokens';
import {
    appendBlock,
    createBlock,
    deleteBlockById,
    deleteBlocksByCid,
    setBlockCid,
    updateBlockParams
} from '../domain/tree';

/** First block a freshly plugged part adds: sensors start as an If that checks them. */
const starterBlock = (mod, conn, connections) => {
    const first = mod.actions && mod.actions[0];
    if (!first) {
        return null;
    }
    if (SILENT_READS.indexOf(first.type) !== -1) {
        const option = buildSensorOptions(connections).find(o => o.cid === conn.id);
        return option ? createBlock('if_then', {params: ifParamsFor(option)}) : null;
    }
    return createBlock(first.type, {cid: conn.id, params: Object.assign({}, first.params || {})});
};

// The project moved to another board.
const onBoard = (state, boardId) => {
    const {connections, program} = moveToBoard(state, boardById(boardId));
    // Where a part's card goes follows the active board, which otherwise changes at the next render.
    setActiveBoard(boardId);
    return Object.assign({}, state, {
        board: boardId,
        connections: spreadConnections(connections),
        program,
        selectedModule: null,
        addTarget: null,
        wireHint: null,
        activeTemplateId: null,
        boardPicker: null
    });
};

/**
 * @param {object} state studio state
 * @param {Function} setState state setter
 * @param {string} [language] board language (boardLanguage.js); MicroPython refuses parts and
 *   templates it cannot run yet
 * @returns {object} studio actions
 */
const useStudioActions = (state, setState, language) => {
    const patch = useCallback(partial => {
        setState(prev => Object.assign({}, prev, partial));
    }, [setState]);

    const selectModule = useCallback(moduleId => {
        setState(prev => {
            const mod = moduleById(moduleId);
            if (comingSoonPart(language, moduleId)) {
                return Object.assign({}, prev, {selectedModule: null, wireHint: `${mod.name}: ${COMING_SOON}`});
            }
            const cloudOn = hasCloud(prev.connections);
            // Parts on the board itself snap in without picking a jack.
            const home = builtInPort(mod);
            if (home) {
                if (prev.connections.some(c => c.moduleId === mod.id)) {
                    return Object.assign({}, prev, {
                        selectedModule: null,
                        wireHint: `${mod.name} is already on the board`
                    });
                }
                let refusal = null;
                if (mod.id === 'cloud') {
                    refusal = cloudAddProblem(prev.connections);
                } else if (cloudOn && mod.onboard) {
                    refusal = `${mod.name} can't be used with Cloud. Remove Cloud first.`;
                }
                if (refusal) {
                    // The Cloud wizard lists what is in the way, with a Remove button for each.
                    return Object.assign({}, prev, mod.id === 'cloud' ?
                        {selectedModule: null, wireHint: null, showCloudSetup: true} :
                        {selectedModule: null, wireHint: refusal});
                }
                const port = portById(home);
                const {words} = activeBoard().cloudOff;
                const plug = {id: uid('conn'), moduleId: mod.id, portId: home, pin: port.pin};
                const conn = Object.assign(plug, clearOffset(plug, prev.connections), {bendX: null, bendY: null});
                const connections = prev.connections.concat([conn]);
                const starter = mod.autoBlock === false ? null : starterBlock(mod, conn, connections);
                let wireHint = `${mod.name} is built into the board, no cable needed`;
                if (mod.id === 'cloud') {
                    wireHint = `Cloud added.${words ? ` ${words} are now off.` : ''}`;
                } else if (!mod.onboard) {
                    wireHint = `${port.about}, no cable needed`;
                }
                playConnect();
                return Object.assign({}, prev, {
                    connections,
                    program: starter ? appendBlock(prev.program, starter, null) : prev.program,
                    selectedModule: null,
                    flashPortId: home,
                    wireHint,
                    showCloudSetup: prev.showCloudSetup || (mod.id === 'cloud' && !prev.cloud),
                    activeTemplateId: null
                });
            }
            if (mod && cloudOn && !fitsWithCloud(mod)) {
                return Object.assign({}, prev, {
                    selectedModule: null,
                    wireHint: cloudOffHint(mod)
                });
            }
            const next = prev.selectedModule === moduleId ? null : moduleId;
            if (next) {
                playTick();
            }
            return Object.assign({}, prev, {selectedModule: next, wireHint: null});
        });
        setTimeout(() => {
            setState(prev => (prev.flashPortId ? Object.assign({}, prev, {flashPortId: null}) : prev));
        }, 450);
        setTimeout(() => {
            setState(prev => (prev.wireHint ? Object.assign({}, prev, {wireHint: null}) : prev));
        }, 4000);
    }, [setState, language]);

    const clearSelection = useCallback(() => {
        setState(prev => (
            prev.selectedModule || prev.wireHint
                ? Object.assign({}, prev, {selectedModule: null, wireHint: null})
                : prev
        ));
    }, [setState]);

    const connectToPort = useCallback(portId => {
        setState(prev => {
            if (!prev.selectedModule) {
                return Object.assign({}, prev, {
                    wireHint: 'Pick a part from the list first'
                });
            }
            const mod = moduleById(prev.selectedModule);
            const port = portById(portId);
            if (!mod || !port) {
                return prev;
            }
            const usedIds = {};
            prev.connections.forEach(c => {
                usedIds[c.portId] = true;
            });
            const cloudOn = hasCloud(prev.connections);
            if (!isPortCompatible(port, mod, usedIds, cloudOn)) {
                return Object.assign({}, prev, {
                    wireHint: compatibilityHint(port, mod, cloudOn)
                });
            }
            const samePort = prev.connections.filter(c => c.portId === portId);
            const shareI2c = port.kind === 'i2c' && (mod.i2c || mod.id === 'oled' || mod.id === 'pulse');
            if (samePort.length && !shareI2c) {
                return Object.assign({}, prev, {
                    wireHint: `${port.label} already has a part plugged in`
                });
            }
            const already = prev.connections.some(c => c.moduleId === mod.id);
            if (already && !canRepeat(mod)) {
                return Object.assign({}, prev, {
                    wireHint: `${mod.name} is already on the board`
                });
            }
            const n = nextCopyNo(prev.connections, mod.id);
            const plug = Object.assign({id: uid('conn'), moduleId: mod.id, portId: port.id, pin: port.pin}, n > 1 ? {n} : {});
            const conn = Object.assign(plug, clearOffset(plug, prev.connections), {bendX: null, bendY: null});
            const connections = prev.connections.concat([conn]);
            const starter = starterBlock(mod, conn, connections);
            const program = starter ? appendBlock(prev.program, starter, null) : prev.program;
            let wireHint = null;
            if (port.boot || (port.strapping && mod.dir === 'out')) {
                wireHint = `Plugged in! If the board won't start or upload, unplug the part from ${port.label} for a moment.`;
            } else if (already) {
                wireHint = `${partName(conn, connections)} added. It has its own blocks and reading.`;
            }
            playConnect();
            return Object.assign({}, prev, {
                connections,
                program,
                selectedModule: null,
                flashPortId: portId,
                wireHint,
                activeTemplateId: null
            });
        });
        setTimeout(() => {
            setState(prev => (prev.flashPortId ? Object.assign({}, prev, {flashPortId: null}) : prev));
        }, 450);
        setTimeout(() => {
            setState(prev => (prev.wireHint ? Object.assign({}, prev, {wireHint: null}) : prev));
        }, 4000);
    }, [setState]);

    const disconnect = useCallback(connectionId => {
        setState(prev => {
            playDisconnect();
            return Object.assign({}, prev, {
                connections: prev.connections.filter(c => c.id !== connectionId),
                program: deleteBlocksByCid(prev.program, connectionId),
                activeTemplateId: null
            });
        });
    }, [setState]);

    const addBlock = useCallback((type, extras) => {
        setState(prev => {
            playTick();
            let nextExtras = extras || {};
            if (type === 'if_then') {
                const seeded = defaultIfParams(prev.connections);
                nextExtras = Object.assign({}, nextExtras, {
                    params: Object.assign({}, seeded, (nextExtras.params || {}))
                });
            }
            if (type === 'show_number' || type === 'serial_var') {
                const values = buildValueOptions(prev.connections);
                const wanted = nextExtras.params && nextExtras.params.varName;
                if (!values.some(v => v.id === wanted)) {
                    nextExtras = Object.assign({}, nextExtras, {
                        params: Object.assign({}, nextExtras.params, {varName: values.length ? values[0].id : ''})
                    });
                }
            }
            const block = createBlock(type, nextExtras);
            return Object.assign({}, prev, {
                program: appendBlock(prev.program, block, prev.addTarget),
                addTarget: null
            });
        });
    }, [setState]);

    const deleteBlock = useCallback(blockId => {
        setState(prev => Object.assign({}, prev, {
            program: deleteBlockById(prev.program, blockId),
            addTarget: prev.addTarget && prev.addTarget.parentId === blockId ? null : prev.addTarget
        }));
    }, [setState]);

    const updateParam = useCallback((blockId, params) => {
        setState(prev => Object.assign({}, prev, {
            program: updateBlockParams(prev.program, blockId, params)
        }));
    }, [setState]);

    /** Point a block at another copy of the same part (LED 1 -> LED 2). */
    const setBlockPart = useCallback((blockId, cid) => {
        setState(prev => Object.assign({}, prev, {
            program: setBlockCid(prev.program, blockId, cid)
        }));
    }, [setState]);

    const setAddTarget = useCallback(target => {
        patch({addTarget: target});
        playTick();
    }, [patch]);

    const clearProgram = useCallback(() => {
        patch({program: [], addTarget: null});
    }, [patch]);

    const moveConnection = useCallback((connectionId, offsetX, offsetY) => {
        setState(prev => Object.assign({}, prev, {
            connections: prev.connections.map(c => (
                c.id === connectionId
                    ? Object.assign({}, c, {offsetX, offsetY})
                    : c
            ))
        }));
    }, [setState]);

    const bendConnection = useCallback((connectionId, bendX, bendY) => {
        setState(prev => Object.assign({}, prev, {
            connections: prev.connections.map(c => (
                c.id === connectionId
                    ? Object.assign({}, c, {bendX, bendY})
                    : c
            ))
        }));
    }, [setState]);

    const loadTemplate = useCallback(templateId => {
        const tpl = templateById(templateId);
        if (!tpl || (language === MICROPYTHON && micropythonGaps(tpl.connections, tpl.program).length)) {
            return;
        }
        playConnect();
        setState(prev => Object.assign({}, prev, {
            connections: spreadConnections(tpl.connections),
            program: JSON.parse(JSON.stringify(tpl.program)),
            ai: cleanAi(tpl.ai),
            projectName: tpl.name,
            activeTemplateId: tpl.id,
            selectedModule: null,
            addTarget: null,
            showProjectLibrary: false,
            showCloudSetup: false,
            view: 'build'
        }));
    }, [setState, language]);

    /** Put the project on another board; parts that have no place there are unplugged. */
    const switchBoard = useCallback(boardId => {
        rememberBoard(boardId);
        setState(prev => (prev.board === boardId ?
            Object.assign({}, prev, {boardPicker: null}) :
            onBoard(prev, boardId)));
        playTick();
    }, [setState]);

    /** The student picked a board: with parts plugged in, ask first and say what will change. */
    const chooseBoard = useCallback(boardId => {
        if (state.connections.length && state.board !== boardId) {
            patch({boardPicker: {to: boardId}});
        } else {
            switchBoard(boardId);
        }
    }, [state.connections, state.board, patch, switchBoard]);

    const setBoardPicker = useCallback(boardPicker => patch({boardPicker}), [patch]);
    const setView = useCallback(view => patch({view}), [patch]);
    const setProjectName = useCallback(projectName => patch({projectName}), [patch]);
    const setCategoryFilter = useCallback(categoryFilter => patch({categoryFilter}), [patch]);
    const setBlockPaletteCategory = useCallback(blockPaletteCategory => patch({blockPaletteCategory}), [patch]);
    const setShowCodePanel = useCallback(showCodePanel => patch({showCodePanel}), [patch]);
    const setShowSerial = useCallback(showSerial => patch({showSerial}), [patch]);
    const setShowProjectLibrary = useCallback(showProjectLibrary => patch({showProjectLibrary}), [patch]);
    const setTheme = useCallback(theme => {
        const next = theme === 'light' ? 'light' : 'dark';
        persistTheme(next);
        patch({theme: next});
    }, [patch]);
    const setCloud = useCallback(cloud => patch({cloud: cloud || null}), [patch]);
    const setShowCloudSetup = useCallback(showCloudSetup => patch({showCloudSetup: showCloudSetup || false}), [patch]);

    return {
        selectModule,
        clearSelection,
        connectToPort,
        disconnect,
        addBlock,
        deleteBlock,
        updateParam,
        setBlockPart,
        setAddTarget,
        clearProgram,
        loadTemplate,
        moveConnection,
        bendConnection,
        switchBoard,
        chooseBoard,
        setBoardPicker,
        setView,
        setProjectName,
        setCategoryFilter,
        setBlockPaletteCategory,
        setShowCodePanel,
        setShowSerial,
        setShowProjectLibrary,
        setTheme,
        setCloud,
        setShowCloudSetup
    };
};

export default useStudioActions;
