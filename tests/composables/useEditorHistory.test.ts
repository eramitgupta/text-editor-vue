import { afterEach, describe, expect, it, vi } from 'vitest';
import { shallowRef } from 'vue';
import { useEditorHistory } from '../../src/composables/useEditorHistory';
import { caretAt, mount } from '../helpers/editor';

function typing(inputType = 'insertText'): InputEvent {
    return new InputEvent('input', { inputType });
}

function setup(html = '<p>a</p>') {
    const root = mount(html);
    const rootRef = shallowRef<HTMLElement | null>(root);
    const changed = vi.fn();
    const write = vi.fn((value: string) => {
        root.innerHTML = value;
    });
    const history = useEditorHistory({ root: rootRef, write, changed });
    history.reset(root.innerHTML);
    const edit = (value: string, event?: InputEvent): void => {
        root.innerHTML = value;
        history.record(value, event);
    };
    return { root, rootRef, history, write, changed, edit };
}

afterEach(() => {
    vi.useRealTimers();
});

describe('useEditorHistory', () => {
    it('starts with nothing to undo or redo after a reset', () => {
        const { history } = setup();

        expect(history.canUndo.value).toBe(false);
        expect(history.canRedo.value).toBe(false);
        expect(history.undo()).toBe(false);
        expect(history.redo()).toBe(false);
    });

    it('undoes and redoes recorded steps', () => {
        const { root, history, edit, changed } = setup('<p>a</p>');
        edit('<p>ab</p>');
        edit('<p>abc</p>');

        expect(history.undo()).toBe(true);
        expect(root.innerHTML).toBe('<p>ab</p>');
        expect(history.undo()).toBe(true);
        expect(root.innerHTML).toBe('<p>a</p>');
        expect(history.canUndo.value).toBe(false);
        expect(history.canRedo.value).toBe(true);

        expect(history.redo()).toBe(true);
        expect(root.innerHTML).toBe('<p>ab</p>');
        expect(changed).toHaveBeenCalledTimes(3);
    });

    it('ignores a record of unchanged HTML', () => {
        const { history, edit } = setup('<p>a</p>');

        edit('<p>a</p>');

        expect(history.canUndo.value).toBe(false);
    });

    it('drops the redo steps when a new change follows an undo', () => {
        const { root, history, edit } = setup('<p>a</p>');
        edit('<p>b</p>');
        history.undo();

        edit('<p>c</p>');

        expect(history.canRedo.value).toBe(false);
        history.undo();
        expect(root.innerHTML).toBe('<p>a</p>');
    });

    it('groups keystrokes typed less than a second apart into one step', () => {
        vi.useFakeTimers();
        const { root, history, edit } = setup('<p></p>');
        edit('<p>h</p>', typing());
        vi.advanceTimersByTime(300);
        edit('<p>he</p>', typing());
        vi.advanceTimersByTime(300);
        edit('<p>hel</p>', typing('deleteContentBackward'));

        history.undo();

        expect(root.innerHTML).toBe('<p></p>');
        expect(history.canUndo.value).toBe(false);
    });

    it('starts a new step after a pause in typing', () => {
        vi.useFakeTimers();
        const { root, history, edit } = setup('<p></p>');
        edit('<p>h</p>', typing());
        vi.advanceTimersByTime(300);
        edit('<p>hi</p>', typing());
        vi.advanceTimersByTime(1500);
        edit('<p>hi!</p>', typing());

        history.undo();
        expect(root.innerHTML).toBe('<p>hi</p>');
        history.undo();
        expect(root.innerHTML).toBe('<p></p>');
    });

    it('does not merge typing with commands or non-typing input', () => {
        vi.useFakeTimers();
        const { root, history, edit } = setup('<p></p>');
        edit('<p>a</p>', typing());
        edit('<p><b>a</b></p>');
        edit('<p><b>a</b>b</p>', typing());
        edit('<p><b>a</b>bc</p>', typing('insertFromPaste'));

        history.undo();
        expect(root.innerHTML).toBe('<p><b>a</b>b</p>');
        history.undo();
        expect(root.innerHTML).toBe('<p><b>a</b></p>');
        history.undo();
        expect(root.innerHTML).toBe('<p>a</p>');
    });

    it('does not merge typing across an undo', () => {
        vi.useFakeTimers();
        const { root, history, edit } = setup('<p></p>');
        edit('<p>a</p>', typing());
        edit('<p>b</p>');
        history.undo();
        edit('<p>ac</p>', typing());

        history.undo();

        expect(root.innerHTML).toBe('<p>a</p>');
    });

    it('records nothing while a batch runs and returns its result', () => {
        const { root, history, edit } = setup('<p>a</p>');

        const result = history.batch(() => {
            edit('<ul><li>a</li></ul><p></p>');
            edit('<ul><li>a</li></ul>');
            return 'done';
        });
        expect(result).toBe('done');
        expect(history.canUndo.value).toBe(false);

        history.record(root.innerHTML);
        history.undo();

        expect(root.innerHTML).toBe('<p>a</p>');
        expect(history.canUndo.value).toBe(false);
    });

    it('ends a batch even when the command throws', () => {
        const { history, edit } = setup('<p>a</p>');

        expect(() =>
            history.batch(() => {
                throw new Error('fail');
            }),
        ).toThrow('fail');
        edit('<p>b</p>');

        expect(history.canUndo.value).toBe(true);
    });

    it('treats a record made while restoring as the same step', () => {
        const root = mount('<p>a</p>');
        const rootRef = shallowRef<HTMLElement | null>(root);
        const history = useEditorHistory({
            root: rootRef,
            changed: () => undefined,
            write: (value) => {
                root.innerHTML = value;
                history.record(`${value}<!-- reformatted -->`);
            },
        });
        history.reset('<p>a</p>');
        history.record('<p>b</p>');

        history.undo();

        expect(history.canUndo.value).toBe(false);
        expect(history.canRedo.value).toBe(true);
        history.redo();
        history.undo();
        expect(root.innerHTML).toBe('<p>a</p><!-- reformatted -->');
    });

    it('keeps at most 100 steps', () => {
        const { history, edit } = setup('<p>0</p>');
        for (let step = 1; step <= 120; step += 1) edit(`<p>${step}</p>`);

        let undone = 0;
        while (history.undo()) undone += 1;

        expect(undone).toBe(99);
    });

    it('puts the caret back where it was for the restored state', () => {
        const root = mount('<p>ab|c</p>');
        const rootRef = shallowRef<HTMLElement | null>(root);
        const history = useEditorHistory({
            root: rootRef,
            changed: () => undefined,
            write: (value) => {
                root.innerHTML = value;
            },
        });
        history.reset(root.innerHTML);
        root.innerHTML = '<p>abcd</p>';
        caretAt(root.querySelector('p')?.firstChild as Text, 4);
        history.record(root.innerHTML);

        history.undo();

        const selection = document.getSelection();
        expect(selection?.anchorNode).toBe(root.querySelector('p')?.firstChild);
        expect(selection?.anchorOffset).toBe(2);
    });

    it('remembers a later caret position for the current state', () => {
        const { root, history, edit } = setup('<p>abc</p>');
        edit('<p>abcdef</p>');
        caretAt(root.querySelector('p')?.firstChild as Text, 1);
        history.rememberSelection();
        history.undo();

        history.redo();

        expect(document.getSelection()?.anchorOffset).toBe(1);
    });

    it('places the caret at the end when no caret was stored', () => {
        const root = mount('<p>abc</p>');
        document.getSelection()?.removeAllRanges();
        const history = useEditorHistory({
            root: shallowRef<HTMLElement | null>(root),
            changed: () => undefined,
            write: (value) => {
                root.innerHTML = value;
            },
        });
        history.reset('<p>abc</p>');
        history.record('<p>xyz</p>');
        root.innerHTML = '<p>xyz</p>';

        history.undo();

        const range = document.getSelection()?.getRangeAt(0);
        expect(range?.collapsed).toBe(true);
        expect(range?.startContainer).toBe(root);
        expect(range?.startOffset).toBe(root.childNodes.length);
    });

    it('cannot move without a connected root', () => {
        const rootRef = shallowRef<HTMLElement | null>(mount('<p>a</p>'));
        const write = vi.fn();
        const history = useEditorHistory({ root: rootRef, write, changed: () => undefined });
        history.reset('<p>a</p>');
        history.record('<p>b</p>');
        rootRef.value = null;

        expect(history.undo()).toBe(false);
        expect(write).not.toHaveBeenCalled();
    });

    it('routes the browser undo and redo input through its own history', () => {
        const { root, history, edit } = setup('<p>a</p>');
        edit('<p>b</p>');
        const undoEvent = new InputEvent('beforeinput', {
            inputType: 'historyUndo',
            cancelable: true,
        });

        history.handleBeforeInput(undoEvent);

        expect(undoEvent.defaultPrevented).toBe(true);
        expect(root.innerHTML).toBe('<p>a</p>');
        history.handleBeforeInput(
            new InputEvent('beforeinput', { inputType: 'historyRedo', cancelable: true }),
        );
        expect(root.innerHTML).toBe('<p>b</p>');
    });

    it('leaves other beforeinput events alone', () => {
        const { history, edit, write } = setup('<p>a</p>');
        edit('<p>b</p>');
        const event = new InputEvent('beforeinput', { inputType: 'insertText', cancelable: true });

        history.handleBeforeInput(event);

        expect(event.defaultPrevented).toBe(false);
        expect(write).not.toHaveBeenCalled();
    });
});
