import { describe, expect, it } from 'vitest';
import { renameElement } from '../../src/core/dom';
import {
    editorRange,
    keepSelection,
    placeCaret,
    placeCaretAfter,
    selectBetween,
    selectRange,
} from '../../src/core/selection';
import { caretAt, mount, selectedText } from '../helpers/editor';

function currentRange(): Range {
    const selection = document.getSelection();
    if (!selection?.rangeCount) throw new Error('no selection');
    return selection.getRangeAt(0);
}

describe('editorRange', () => {
    it('returns the range when the selection is inside the root', () => {
        const root = mount('<p>a[bc]d</p>');
        expect(editorRange(root)?.toString()).toBe('bc');
    });

    it('returns null when there is no selection', () => {
        const root = mount('<p>abc</p>');
        document.getSelection()?.removeAllRanges();
        expect(editorRange(root)).toBeNull();
    });

    it('returns null when the selection is outside the root', () => {
        const root = mount('<p>abc</p>');
        const other = mount('<p>x|y</p>');
        expect(editorRange(other)).not.toBeNull();
        expect(editorRange(root)).toBeNull();
    });
});

describe('selectRange', () => {
    it('replaces the current selection with the range', () => {
        const root = mount('<p>[ab]cd</p>');
        const range = document.createRange();
        const text = root.querySelector('p')?.firstChild as Text;
        range.setStart(text, 2);
        range.setEnd(text, 4);
        selectRange(range);
        expect(selectedText()).toBe('cd');
        expect(document.getSelection()?.rangeCount).toBe(1);
    });
});

describe('placeCaret', () => {
    it('puts a collapsed caret at the offset', () => {
        const root = mount('<p>abc</p>');
        const text = root.querySelector('p')?.firstChild as Text;
        placeCaret(text, 2);
        const range = currentRange();
        expect(range.collapsed).toBe(true);
        expect(range.startContainer).toBe(text);
        expect(range.startOffset).toBe(2);
    });
});

describe('placeCaretAfter', () => {
    it('puts a collapsed caret right after the node', () => {
        const root = mount('<p><strong>a</strong>b</p>');
        const strong = root.querySelector('strong') as HTMLElement;
        placeCaretAfter(strong);
        const range = currentRange();
        expect(range.collapsed).toBe(true);
        expect(range.startContainer).toBe(root.querySelector('p'));
        expect(range.startOffset).toBe(1);
    });
});

describe('selectBetween', () => {
    it('selects whole text nodes from start to end', () => {
        const root = mount('<p>ab</p><p>cd</p>');
        const [first, second] = root.querySelectorAll('p');
        selectBetween(first?.firstChild as Text, second?.firstChild as Text);
        const range = currentRange();
        expect(range.startContainer).toBe(first?.firstChild);
        expect(range.startOffset).toBe(0);
        expect(range.endContainer).toBe(second?.firstChild);
        expect(range.endOffset).toBe(2);
    });

    it('selects around elements', () => {
        const root = mount('<p><strong>ab</strong><em>cd</em></p>');
        const paragraph = root.querySelector('p') as HTMLElement;
        selectBetween(root.querySelector('strong') as Node, root.querySelector('em') as Node);
        const range = currentRange();
        expect(range.startContainer).toBe(paragraph);
        expect(range.startOffset).toBe(0);
        expect(range.endContainer).toBe(paragraph);
        expect(range.endOffset).toBe(2);
        expect(selectedText()).toBe('abcd');
    });
});

describe('keepSelection', () => {
    it('returns the result of the change', () => {
        const root = mount('<p>a|b</p>');
        expect(keepSelection(root, () => 42)).toBe(42);
    });

    it('puts the selection back on moved text nodes', () => {
        const root = mount('<p>a[bc]d</p>');
        const text = root.querySelector('p')?.firstChild as Text;
        keepSelection(root, () => {
            const div = document.createElement('div');
            div.append(text);
            root.replaceChildren(div);
        });
        expect(root.innerHTML).toBe('<div>abcd</div>');
        expect(selectedText()).toBe('bc');
    });

    it('follows renamed elements', () => {
        const root = mount('<p>ab</p>');
        const paragraph = root.querySelector('p') as HTMLElement;
        caretAt(paragraph, 1);
        keepSelection(root, () => renameElement(paragraph, 'h1'));
        const range = currentRange();
        expect(range.startContainer).toBe(root.querySelector('h1'));
        expect(range.startOffset).toBe(1);
    });

    it('clamps offsets that no longer fit', () => {
        const root = mount('<p>ab|cd</p>');
        const text = root.querySelector('p')?.firstChild as Text;
        keepSelection(root, () => {
            text.data = 'a';
        });
        expect(currentRange().startOffset).toBe(1);
    });

    it('does not throw when the selected nodes left the root', () => {
        const root = mount('<p>a|b</p>');
        const change = (): void => root.replaceChildren(document.createElement('p'));
        expect(() => keepSelection(root, change)).not.toThrow();
        expect(root.innerHTML).toBe('<p></p>');
    });

    it('does nothing to the selection when it was outside the root', () => {
        const root = mount('<p>ab</p>');
        const other = mount('<p>x|y</p>');
        const otherText = other.querySelector('p')?.firstChild;
        keepSelection(root, () => root.replaceChildren());
        expect(currentRange().startContainer).toBe(otherText);
    });
});
