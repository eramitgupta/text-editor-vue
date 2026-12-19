import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mount } from '../helpers/editor';

type ExecuteClipboardCommand =
    (typeof import('../../src/commands/clipboardCommands'))['executeClipboardCommand'];

interface ClipboardStub {
    write: ReturnType<typeof vi.fn>;
    writeText: ReturnType<typeof vi.fn>;
    readText: ReturnType<typeof vi.fn>;
}

/** Records what the command puts on the system clipboard. */
class ClipboardItemStub {
    constructor(public readonly items: Record<string, Blob>) {}
}

let executeClipboardCommand: ExecuteClipboardCommand;
let clipboard: ClipboardStub;

function stubClipboard(value: Partial<ClipboardStub> | undefined): void {
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value });
}

async function writtenItems(): Promise<Record<string, string>> {
    const [items] = clipboard.write.mock.calls[0]?.[0] as ClipboardItemStub[];
    const entries = Object.entries(items?.items ?? {});
    return Object.fromEntries(
        await Promise.all(entries.map(async ([type, blob]) => [type, await blob.text()])),
    );
}

beforeEach(async () => {
    vi.resetModules();
    ({ executeClipboardCommand } = await import('../../src/commands/clipboardCommands'));
    clipboard = {
        write: vi.fn().mockResolvedValue(undefined),
        writeText: vi.fn().mockResolvedValue(undefined),
        readText: vi.fn().mockResolvedValue(''),
    };
    stubClipboard(clipboard);
    vi.stubGlobal('ClipboardItem', ClipboardItemStub);
});

afterEach(() => {
    delete (navigator as { clipboard?: unknown }).clipboard;
    vi.unstubAllGlobals();
});

describe('copy', () => {
    it('writes the selection as HTML and text without changing the content', async () => {
        const root = mount('<p>[a<em>b</em>]c</p>');

        expect(await executeClipboardCommand(root, 'copy')).toBe(true);
        expect(root.innerHTML).toBe('<p>a<em>b</em>c</p>');
        expect(await writtenItems()).toEqual({
            'text/html': 'a<em>b</em>',
            'text/plain': 'ab',
        });
    });

    it('keeps the inline formatting around a selection inside it', async () => {
        const root = mount('<p>x<a href="https://x.test"><strong>a[b]c</strong></a>y</p>');

        await executeClipboardCommand(root, 'copy');

        expect(await writtenItems()).toEqual({
            'text/html': '<a href="https://x.test"><strong>b</strong></a>',
            'text/plain': 'b',
        });
    });

    it('does not wrap the selection in its block', async () => {
        const root = mount('<h2>a[b]c</h2>');

        await executeClipboardCommand(root, 'copy');

        expect((await writtenItems())['text/html']).toBe('b');
    });

    it('falls back to plain text when rich clipboard items are unavailable', async () => {
        vi.stubGlobal('ClipboardItem', undefined);
        const root = mount('<p>[a<em>b</em>]c</p>');

        expect(await executeClipboardCommand(root, 'copy')).toBe(true);
        expect(clipboard.write).not.toHaveBeenCalled();
        expect(clipboard.writeText).toHaveBeenCalledWith('ab');
    });

    it.each([
        ['a collapsed selection', () => mount('<p>a|b</p>')],
        ['no selection', () => mount('<p>ab</p>')],
        [
            'a selection outside the editor',
            () => {
                const root = mount('<p>ab</p>');
                mount('<p>[cd]</p>');
                return root;
            },
        ],
    ])('copies nothing with %s', async (_, setup) => {
        const root = setup();

        expect(await executeClipboardCommand(root, 'copy')).toBe(false);
        expect(clipboard.write).not.toHaveBeenCalled();
        expect(clipboard.writeText).not.toHaveBeenCalled();
    });

    it('still succeeds when the system clipboard refuses the write', async () => {
        clipboard.write.mockRejectedValue(new Error('denied'));
        const root = mount('<p>[ab]</p>');

        expect(await executeClipboardCommand(root, 'copy')).toBe(true);
    });
});

describe('cut', () => {
    it('writes the selection and removes it from the content', async () => {
        const root = mount('<p>x[a<em>b</em>]c</p>');

        expect(await executeClipboardCommand(root, 'cut')).toBe(true);
        expect(root.innerHTML).toBe('<p>xc</p>');
        expect(await writtenItems()).toEqual({
            'text/html': 'a<em>b</em>',
            'text/plain': 'ab',
        });
    });

    it('cuts nothing with a collapsed selection', async () => {
        const root = mount('<p>a|b</p>');

        expect(await executeClipboardCommand(root, 'cut')).toBe(false);
        expect(root.innerHTML).toBe('<p>ab</p>');
    });
});

describe('paste', () => {
    it('pastes the editor copy with its formatting while the system clipboard matches it', async () => {
        const root = mount('<p>[a<em>b</em>]c</p>');
        await executeClipboardCommand(root, 'cut');
        clipboard.readText.mockResolvedValue('ab');

        expect(await executeClipboardCommand(root, 'paste')).toBe(true);
        expect(root.innerHTML).toBe('<p>a<em>b</em>c</p>');
    });

    it('pastes the editor copy from memory when the system clipboard cannot be read', async () => {
        clipboard.write.mockRejectedValue(new Error('denied'));
        clipboard.readText.mockRejectedValue(new Error('denied'));
        const root = mount('<p>[<strong>ab</strong>]</p>');
        await executeClipboardCommand(root, 'copy');
        const target = mount('<p>x|</p>');

        expect(await executeClipboardCommand(target, 'paste')).toBe(true);
        expect(target.innerHTML).toBe('<p>x<strong>ab</strong></p>');
    });

    it('pastes the editor copy from memory when there is no clipboard API', async () => {
        const root = mount('<p>[a<em>b</em>]</p>');
        await executeClipboardCommand(root, 'copy');
        stubClipboard(undefined);
        const target = mount('<p>x|</p>');

        expect(await executeClipboardCommand(target, 'paste')).toBe(true);
        expect(target.innerHTML).toBe('<p>xa<em>b</em></p>');
    });

    it('pastes newer system clipboard text as escaped plain text', async () => {
        const root = mount('<p>[a<em>b</em>]</p>');
        await executeClipboardCommand(root, 'copy');
        clipboard.readText.mockResolvedValue('<b>1</b>\n2');
        const target = mount('<p>x|y</p>');

        expect(await executeClipboardCommand(target, 'paste')).toBe(true);
        expect(target.innerHTML).toBe('<p>x&lt;b&gt;1&lt;/b&gt;<br>2y</p>');
    });

    it('pastes system clipboard text when the editor copied nothing', async () => {
        clipboard.readText.mockResolvedValue('plain & simple');
        const root = mount('<p>[old]</p>');

        expect(await executeClipboardCommand(root, 'paste')).toBe(true);
        expect(root.innerHTML).toBe('<p>plain &amp; simple</p>');
    });

    it.each([
        ['there is no clipboard API', () => stubClipboard(undefined)],
        ['the clipboard cannot be read', () => clipboard.readText.mockRejectedValue(new Error())],
    ])('pastes nothing when %s and the editor copied nothing', async (_, setup) => {
        setup();
        const root = mount('<p>a|b</p>');

        expect(await executeClipboardCommand(root, 'paste')).toBe(false);
        expect(root.innerHTML).toBe('<p>ab</p>');
    });
});

describe('pasteText', () => {
    it('pastes the editor copy without its formatting', async () => {
        const root = mount('<p>[a<em>b</em>]</p>');
        await executeClipboardCommand(root, 'copy');
        clipboard.readText.mockResolvedValue('ab');
        const target = mount('<p>x|</p>');

        expect(await executeClipboardCommand(target, 'pasteText')).toBe(true);
        expect(target.innerHTML).toBe('<p>xab</p>');
    });

    it('pastes system clipboard text with line breaks', async () => {
        clipboard.readText.mockResolvedValue('one\ntwo');
        const root = mount('<p>|</p>');

        expect(await executeClipboardCommand(root, 'pasteText')).toBe(true);
        expect(root.innerHTML).toBe('<p>one<br>two</p>');
    });
});
