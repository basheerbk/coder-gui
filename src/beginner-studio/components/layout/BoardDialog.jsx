import React, {useEffect} from 'react';

import {BOARD_ART} from '../../assets/hub';
import {useStudio} from '../../context/StudioContext.jsx';
import {useUpload} from '../../context/UploadContext.jsx';
import {BOARDS, boardById, canOpenBoard} from '../../domain/boards';
import {partName} from '../../domain/partCopies';
import {moveToBoard} from '../../domain/switchBoard';
import {Button} from '../cloud/wizardUi.jsx';
import Modal from '../shared/Modal.jsx';

const Tag = ({color, children}) => (
    <span
        style={{
            fontSize: 11,
            fontWeight: 700,
            color,
            border: `1px solid ${color}`,
            borderRadius: 999,
            padding: '2px 8px'
        }}
    >
        {children}
    </span>
);

const BoardCard = ({K, board, current, pluggedIn, disabled, onChoose}) => (
    <button
        type="button"
        aria-pressed={current}
        autoFocus={current}
        disabled={disabled}
        onClick={onChoose}
        style={{
            font: 'inherit',
            textAlign: 'left',
            color: K.text,
            background: K.surface,
            border: `2px solid ${current ? K.accent : K.border}`,
            borderRadius: 12,
            padding: 12,
            cursor: disabled ? 'default' : 'pointer',
            opacity: disabled ? 0.6 : 1
        }}
    >
        <img
            alt=""
            src={BOARD_ART[board.id].picture}
            style={{display: 'block', width: '100%', height: 210, objectFit: 'contain', marginBottom: 10}}
        />
        <div style={{fontSize: 14, fontWeight: 700}}>{board.name}</div>
        <div style={{fontSize: 12, color: K.sub, marginTop: 2, lineHeight: 1.4}}>{board.looks}</div>
        <div style={{display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8, minHeight: 21}}>
            {current ? <Tag color={K.accent}>{'This project'}</Tag> : null}
            {pluggedIn ? <Tag color={K.green}>{'Plugged in'}</Tag> : null}
        </div>
    </button>
);

// The student looks at the board on the table and presses its picture.
const PickBoard = ({K}) => {
    const {board, aiBusy, chooseBoard} = useStudio();
    const {busy, connected, pluggedIn} = useUpload();
    const wait = busy || aiBusy;
    return (
        <React.Fragment>
            <p style={{margin: '0 0 12px', fontSize: 13, color: K.sub, lineHeight: 1.5}}>
                {wait ?
                    'Your board is busy. Wait until it is done, then choose.' :
                    'Which one do you have? Parts, projects and jacks follow the board.'}
            </p>
            <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12}}>
                {BOARDS.filter(({id}) => canOpenBoard(id)).map(item => (
                    <BoardCard
                        key={item.id}
                        K={K}
                        board={item}
                        current={item.id === board}
                        pluggedIn={connected && Boolean(pluggedIn) && pluggedIn.id === item.id}
                        disabled={wait}
                        onChoose={() => chooseBoard(item.id)}
                    />
                ))}
            </div>
        </React.Fragment>
    );
};

// Before a project with parts moves: what will be unplugged.
const ConfirmSwitch = ({K, board, onClose}) => {
    const {connections, program, switchBoard} = useStudio();
    const {removed} = moveToBoard({connections, program}, board);
    const names = removed.map(conn => partName(conn, connections)).filter(Boolean);
    const stays = connections.length > removed.length;
    const lost = names.length === 1 ? 'it and removes its' : 'them and removes their';
    const text = {margin: '0 0 10px', fontSize: 13, lineHeight: 1.5, color: K.text};
    return (
        <React.Fragment>
            <div style={{display: 'flex', gap: 16, alignItems: 'flex-start'}}>
                <img
                    alt=""
                    src={BOARD_ART[board.id].picture}
                    style={{width: 120, height: 170, objectFit: 'contain', flexShrink: 0}}
                />
                <div style={{minWidth: 0, flex: 1}}>
                    {names.length ? (
                        <React.Fragment>
                            <p style={text}>{`The ${board.name} has no place for:`}</p>
                            <ul style={Object.assign({}, text, {paddingLeft: 20})}>
                                {names.map(name => <li key={name}><b>{name}</b></li>)}
                            </ul>
                            <p style={text}>
                                {`Switching unplugs ${lost} blocks.${stays ? ' Your other parts stay.' : ''}`}
                            </p>
                        </React.Fragment>
                    ) : <p style={text}>{'All your parts work with this board.'}</p>}
                    <p style={Object.assign({}, text, {color: K.sub, marginBottom: 0})}>
                        {stays ? 'Plug your parts in where the new picture shows them. ' : ''}
                        {'Undo brings everything back.'}
                    </p>
                </div>
            </div>
            <div style={{display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 16}}>
                <Button
                    K={K}
                    onClick={onClose}
                >
                    {'Cancel'}
                </Button>
                <Button
                    K={K}
                    kind="primary"
                    autoFocus
                    onClick={() => switchBoard(board.id)}
                >
                    {'Switch board'}
                </Button>
            </div>
        </React.Fragment>
    );
};

const OpenDialog = ({to}) => {
    const {K, setBoardPicker} = useStudio();
    const board = to ? boardById(to) : null;
    const close = () => setBoardPicker(null);

    useEffect(() => {
        const onKey = event => {
            if (event.key === 'Escape') {
                setBoardPicker(null);
            }
        };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, [setBoardPicker]);

    return (
        <Modal
            title={board ? `Switch to the ${board.name}?` : 'Choose your board'}
            onClose={close}
            width={520}
        >
            {board ? (
                <ConfirmSwitch
                    K={K}
                    board={board}
                    onClose={close}
                />
            ) : <PickBoard K={K} />}
        </Modal>
    );
};

/**
 * Which board the project is for: pick one, and confirm when parts are plugged in. Opened by the board's
 * name in the build view, the account menu and the note about a board of another sort on USB.
 * @returns {React.ReactElement|null} the dialog while it is open
 */
const BoardDialog = () => {
    const {boardPicker} = useStudio();
    return boardPicker ? <OpenDialog to={boardPicker.to} /> : null;
};

export default BoardDialog;
