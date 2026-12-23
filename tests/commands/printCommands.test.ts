import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mount } from '../helpers/editor';
import { printEditorContent } from '../../src/commands/printCommands';
import { PRINT_CONTENT_STYLES } from '../../src/constants/printStyles';

interface PrintSnapshot {
    bodyClass: string;
    content: string | undefined;
    contentDir: string | undefined;
    fontFamily: string | undefined;
    styles: string[];
}

let print: ReturnType<typeof vi.fn>;
let snapshot: PrintSnapshot | null;

function printContent(): HTMLElement | null {
    return document.body.querySelector<HTMLElement>(':scope > main.erag-print-portal');
}

function printStyles(): HTMLStyleElement[] {
    return [...document.head.querySelectorAll<HTMLStyleElement>('style[data-erag-print-style]')];
}

beforeEach(() => {
    snapshot = null;
    print = vi.fn(() => {
        const content = printContent();
        snapshot = {
            bodyClass: document.body.className,
            content: content?.innerHTML,
            contentDir: content?.dir,
            fontFamily: content?.style.fontFamily,
            styles: printStyles().map((style) => style.textContent ?? ''),
        };
    });
    Object.defineProperty(window, 'print', { configurable: true, value: print });
});

afterEach(() => {
    delete (window as { print?: unknown }).print;
    vi.useRealTimers();
    window.dispatchEvent(new Event('afterprint'));
});

describe('printEditorContent', () => {
    it('prints a sanitized copy of the content in a print-only portal', () => {
        const root = mount(
            '<p>a<strong>b</strong></p><script>alert(1)</script><img src="x.png" onerror="alert(2)">',
        );

        expect(printEditorContent(root)).toBe(true);
        expect(print).toHaveBeenCalledOnce();
        expect(snapshot).toMatchObject({
            bodyClass: 'erag-is-printing',
            content: '<p>a<strong>b</strong></p><img src="x.png">',
            contentDir: 'ltr',
            styles: [PRINT_CONTENT_STYLES],
        });
        expect(root.innerHTML).toBe(
            '<p>a<strong>b</strong></p><script>alert(1)</script><img src="x.png" onerror="alert(2)">',
        );
    });

    it('keeps right-to-left content right to left', () => {
        const root = mount('<p>שלום</p>');
        root.dir = 'rtl';

        printEditorContent(root);

        expect(snapshot?.contentDir).toBe('rtl');
    });

    it('copies the editor typography onto the printed content', () => {
        const root = mount('<p>ab</p>');
        root.style.fontFamily = 'Georgia';

        printEditorContent(root);

        expect(snapshot?.fontFamily).toBe('Georgia');
    });

    it('removes the print content after printing', () => {
        const root = mount('<p>ab</p>');

        printEditorContent(root);
        window.dispatchEvent(new Event('afterprint'));

        expect(printContent()).toBeNull();
        expect(printStyles()).toEqual([]);
        expect(document.body.classList.contains('erag-is-printing')).toBe(false);
    });

    it('removes the print content after a second when afterprint never fires', () => {
        vi.useFakeTimers();
        const root = mount('<p>ab</p>');

        printEditorContent(root);
        vi.advanceTimersByTime(999);
        expect(printContent()).not.toBeNull();

        vi.advanceTimersByTime(1);
        expect(printContent()).toBeNull();
        expect(printStyles()).toEqual([]);
        expect(document.body.classList.contains('erag-is-printing')).toBe(false);
    });

    it('cleans up and returns false when printing fails', () => {
        print.mockImplementation(() => {
            throw new Error('blocked');
        });
        const root = mount('<p>ab</p>');

        expect(printEditorContent(root)).toBe(false);
        expect(printContent()).toBeNull();
        expect(printStyles()).toEqual([]);
        expect(document.body.classList.contains('erag-is-printing')).toBe(false);
    });
});
