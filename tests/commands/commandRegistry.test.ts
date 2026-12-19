import { afterEach, describe, expect, it, vi } from 'vitest';
import { mount } from '../helpers/editor';
import {
    executeAsyncEditorCommand,
    executeEditorCommand,
    isEditorCommandActive,
    isTableCommand,
} from '../../src/commands/commandRegistry';

const TABLE_COMMANDS = [
    'deleteTable',
    'cellProperties',
    'mergeCells',
    'splitCell',
    'rowBefore',
    'rowAfter',
    'deleteRow',
    'columnBefore',
    'columnAfter',
    'deleteColumn',
];

const CHECKLIST =
    '<ul data-erag-checklist="true"><li data-erag-checklist-item="true"><input type="checkbox" contenteditable="false" data-erag-checklist-checkbox="true">&nbsp;ab</li></ul>';

afterEach(() => {
    delete (window as { print?: unknown }).print;
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    document.body.classList.remove('erag-is-printing');
    document.querySelectorAll('.erag-print-portal,[data-erag-print-style]').forEach((node) => {
        node.remove();
    });
});

describe('executeEditorCommand', () => {
    it('runs table commands on the table at the caret', () => {
        const root = mount('<table><tbody><tr><td>a|</td><td>b</td></tr></tbody></table>');

        expect(executeEditorCommand(root, 'deleteColumn')).toBe(true);
        expect(root.innerHTML).toBe('<table><tbody><tr><td>b</td></tr></tbody></table>');
    });

    it('turns the selection into a checklist', () => {
        const root = mount('<p>a|b</p>');

        expect(executeEditorCommand(root, 'checklist')).toBe(true);
        expect(root.innerHTML).toBe(CHECKLIST);
    });

    it.each([
        ['bullist', 'ul'],
        ['numlist', 'ol'],
    ])('%s toggles a <%s> list on and off', (id, tag) => {
        const root = mount('<p>a|b</p>');

        expect(executeEditorCommand(root, id)).toBe(true);
        expect(root.innerHTML).toBe(`<${tag}><li>ab</li></${tag}>`);

        expect(executeEditorCommand(root, id)).toBe(true);
        expect(root.innerHTML).toBe('<p>ab</p>');
    });

    it.each([
        ['bullist', 'ul', 'square'],
        ['numlist', 'ol', 'lower-roman'],
    ])('%s with a value sets the <%s> list style', (id, tag, style) => {
        const root = mount('<p>a|b</p>');

        expect(executeEditorCommand(root, id, style)).toBe(true);
        expect(root.innerHTML).toBe(
            `<${tag} style="list-style-type: ${style};"><li>ab</li></${tag}>`,
        );

        expect(executeEditorCommand(root, id, style)).toBe(true);
        expect(root.innerHTML).toBe(
            `<${tag} style="list-style-type: ${style};"><li>ab</li></${tag}>`,
        );
    });

    it('inserts a horizontal rule followed by an empty paragraph', () => {
        const root = mount('<p>a|b</p>');

        expect(executeEditorCommand(root, 'hr')).toBe(true);
        expect(root.innerHTML).toBe('<p>a</p><hr><p><br></p><p>b</p>');
    });

    it('inserts an anchor with a random id', () => {
        vi.spyOn(globalThis.crypto, 'randomUUID').mockReturnValue(
            '00000000-0000-4000-8000-000000000000',
        );
        const root = mount('<p>a|b</p>');

        expect(executeEditorCommand(root, 'anchor')).toBe(true);
        expect(root.innerHTML).toBe(
            '<p>a<a id="00000000-0000-4000-8000-000000000000" name="anchor"></a>b</p>',
        );
    });

    it('falls back to a timestamp id for an anchor without crypto.randomUUID', () => {
        vi.stubGlobal('crypto', {});
        vi.spyOn(Date, 'now').mockReturnValue(1234);
        const root = mount('<p>a|b</p>');

        expect(executeEditorCommand(root, 'anchor')).toBe(true);
        expect(root.innerHTML).toBe('<p>a<a id="1234" name="anchor"></a>b</p>');
    });

    it('prints the editor content', () => {
        const print = vi.fn();
        Object.defineProperty(window, 'print', { configurable: true, value: print });
        const root = mount('<p>ab</p>');

        expect(executeEditorCommand(root, 'print')).toBe(true);
        expect(print).toHaveBeenCalledOnce();
    });

    it('passes other commands and their value to formatting', () => {
        const root = mount('<p>[ab]</p>');

        expect(executeEditorCommand(root, 'forecolor', 'red')).toBe(true);
        expect(root.innerHTML).toBe('<p><span style="color: red;">ab</span></p>');
    });

    it('returns false for an unknown command', () => {
        const root = mount('<p>[ab]</p>');

        expect(executeEditorCommand(root, 'unknown')).toBe(false);
        expect(root.innerHTML).toBe('<p>ab</p>');
    });
});

describe('executeAsyncEditorCommand', () => {
    afterEach(() => {
        delete (navigator as { clipboard?: unknown }).clipboard;
    });

    it.each(['cut', 'copy', 'paste', 'pasteText'])('runs %s as a clipboard command', async (id) => {
        const readText = vi.fn().mockResolvedValue('');
        Object.defineProperty(navigator, 'clipboard', {
            configurable: true,
            value: { readText, write: vi.fn(), writeText: vi.fn() },
        });
        const root = mount('<p>a|b</p>');

        await executeAsyncEditorCommand(root, id);

        expect(readText).toHaveBeenCalledTimes(id.startsWith('paste') ? 1 : 0);
    });

    it('copies the selection', async () => {
        const writeText = vi.fn().mockResolvedValue(undefined);
        Object.defineProperty(navigator, 'clipboard', {
            configurable: true,
            value: { writeText },
        });
        const root = mount('<p>[ab]</p>');

        expect(await executeAsyncEditorCommand(root, 'copy')).toBe(true);
        expect(writeText).toHaveBeenCalledWith('ab');
    });

    it('returns false for other commands', async () => {
        const root = mount('<p>[ab]</p>');

        expect(await executeAsyncEditorCommand(root, 'bold')).toBe(false);
        expect(root.innerHTML).toBe('<p>ab</p>');
    });
});

describe('isEditorCommandActive', () => {
    it.each([
        ['bold', '<p><strong>a|b</strong></p>', true],
        ['bold', '<p>a|b</p>', false],
        ['inlineCode', '<p><code>a|b</code></p>', true],
        ['aligncenter', '<p style="text-align: center;">a|b</p>', true],
        ['aligncenter', '<p>a|b</p>', false],
        ['alignleft', '<p>a|b</p>', true],
        ['bullist', '<ul><li>a|b</li></ul>', true],
        ['bullist', '<ol><li>a|b</li></ol>', false],
        ['bullist', CHECKLIST.replace('&nbsp;ab', '&nbsp;a|b'), false],
        ['numlist', '<ol><li>a|b</li></ol>', true],
        ['numlist', '<p>a|b</p>', false],
        ['checklist', CHECKLIST.replace('&nbsp;ab', '&nbsp;a|b'), true],
        ['checklist', '<ul><li>a|b</li></ul>', false],
        ['hr', '<p>a|b</p>', false],
    ])('%s in %s is %s', (id, html, active) => {
        const root = mount(html);

        expect(isEditorCommandActive(root, id)).toBe(active);
    });
});

describe('isTableCommand', () => {
    it.each(TABLE_COMMANDS)('%s is a table command', (id) => {
        expect(isTableCommand(id)).toBe(true);
    });

    it.each(['insertTable', 'tableProperties', 'bold', ''])('%s is not a table command', (id) => {
        expect(isTableCommand(id)).toBe(false);
    });
});
