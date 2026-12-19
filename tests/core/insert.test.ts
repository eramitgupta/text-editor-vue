import { describe, expect, it } from 'vitest';
import { blockAtCaret, deleteRange, deleteSelection, insertText } from '../../src/core/insert';
import { ensurePendingFormat } from '../../src/core/pending';
import { editorRange } from '../../src/core/selection';
import { mount, selectedText } from '../helpers/editor';

function range(root: HTMLElement): Range {
    return editorRange(root) as Range;
}

/** Marks the caret with `|` in a copy of the root's HTML. */
function withCaret(root: HTMLElement): string {
    const current = range(root);
    const marker = document.createTextNode('|');
    current.insertNode(marker);
    const html = root.innerHTML;
    marker.remove();
    root.normalize();
    return html;
}

describe('deleteRange', () => {
    it('deletes text inside one block', () => {
        const root = mount('<p>a[bc]d</p>');
        const current = range(root);
        deleteRange(root, current);
        expect(root.innerHTML).toBe('<p>ad</p>');
        expect(current.collapsed).toBe(true);
    });

    it('joins the second block into the first', () => {
        const root = mount('<p>a[b</p><h2>c]d</h2>');
        deleteRange(root, range(root));
        expect(root.innerHTML).toBe('<p>ad</p>');
    });

    it.each([
        ['<p>a[b</p><ul><li>c]d</li></ul>', '<p>ad</p>'],
        ['<p>a[b</p><blockquote><p>c]d</p></blockquote>', '<p>ad</p>'],
        ['<p>a[b</p><ul><li>c]d</li><li>e</li></ul>', '<p>ad</p><ul><li>e</li></ul>'],
        ['<ul><li>a[b</li></ul><p>c]d</p>', '<ul><li>ad</li></ul>'],
    ])('removes wrappers left empty: %s', (html, expected) => {
        const root = mount(html);
        deleteRange(root, range(root));
        expect(root.innerHTML).toBe(expected);
    });

    it('fills a block it empties with a line break', () => {
        const root = mount('<p>[ab]</p>');
        deleteRange(root, range(root));
        expect(root.innerHTML).toBe('<p><br></p>');
    });

    it('does nothing for a collapsed range', () => {
        const root = mount('<p>a|b</p>');
        deleteRange(root, range(root));
        expect(root.innerHTML).toBe('<p>ab</p>');
    });
});

describe('deleteSelection', () => {
    it('deletes the selection and leaves a caret', () => {
        const root = mount('<p>a[b]c</p>');
        expect(deleteSelection(root)).toBe(true);
        expect(withCaret(root)).toBe('<p>a|c</p>');
    });

    it('leaves one empty paragraph when everything is deleted', () => {
        const root = mount('<ol><li>[one</li><li>two</li></ol><p>three]</p>');
        expect(deleteSelection(root)).toBe(true);
        expect(withCaret(root)).toBe('<p>|<br></p>');
    });

    it('deletes across blocks', () => {
        const root = mount('<p>a[b</p><p>c]d</p>');
        expect(deleteSelection(root)).toBe(true);
        expect(root.innerHTML).toBe('<p>ad</p>');
    });

    it('returns false for a collapsed caret', () => {
        const root = mount('<p>a|b</p>');
        expect(deleteSelection(root)).toBe(false);
        expect(root.innerHTML).toBe('<p>ab</p>');
    });

    it('returns false without a selection in the editor', () => {
        const root = mount('<p>ab</p>');
        expect(deleteSelection(root)).toBe(false);
    });
});

describe('insertText', () => {
    it('inserts at the caret and moves the caret after the text', () => {
        const root = mount('<p>a|b</p>');
        expect(insertText(root, 'XY')).toBe(true);
        expect(withCaret(root)).toBe('<p>aXY|b</p>');
    });

    it('replaces the selection', () => {
        const root = mount('<p>a[b]c</p>');
        insertText(root, 'X');
        expect(selectedText()).toBe('');
        expect(withCaret(root)).toBe('<p>aX|c</p>');
    });

    it('drops the placeholder line break of an empty block', () => {
        const root = mount('<p>|<br></p>');
        insertText(root, 'X');
        expect(root.innerHTML).toBe('<p>X</p>');
    });

    it('drops the placeholder of an empty last line once it has text', () => {
        const root = mount('<p>a<br>|<br></p>');
        insertText(root, 'X');
        expect(root.innerHTML).toBe('<p>a<br>X</p>');
    });

    it('keeps a trailing pair of line breaks, which holds an empty line', () => {
        const root = mount('<p>|a<br><br></p>');
        insertText(root, 'X');
        expect(root.innerHTML).toBe('<p>Xa<br><br></p>');
    });

    it('creates a paragraph in an empty root', () => {
        const root = mount('|');
        insertText(root, 'X');
        expect(withCaret(root)).toBe('<p>X|</p>');
    });

    it('wraps loose text in a paragraph before inserting', () => {
        const root = mount('a|b');
        insertText(root, 'X');
        expect(withCaret(root)).toBe('<p>aX|b</p>');
    });

    it('applies a pending format to the typed text', () => {
        const root = mount('<p>a|</p>');
        ensurePendingFormat(root, range(root)).add.add('bold');
        insertText(root, 'X');
        expect(root.innerHTML).toBe('<p>a<strong>X</strong></p>');
    });
});

describe('blockAtCaret', () => {
    it('returns the block around the caret', () => {
        const root = mount('<p>a|</p>');
        expect(blockAtCaret(root, range(root))).toBe(root.firstChild);
        expect(root.innerHTML).toBe('<p>a</p>');
    });

    it('returns null for an empty root', () => {
        const root = mount('|');
        expect(blockAtCaret(root, range(root))).toBeNull();
    });

    it('wraps loose text in a paragraph and keeps the caret in the text', () => {
        const root = mount('<p>x</p>a<b>b|</b><p>c</p>');
        const current = range(root);
        const block = blockAtCaret(root, current);
        expect(root.innerHTML).toBe('<p>x</p><p>a<b>b</b></p><p>c</p>');
        expect(block).toBe(root.childNodes[1]);
        expect(current.startContainer.textContent).toBe('b');
        expect(current.startOffset).toBe(1);
    });

    it('moves a caret between loose nodes into the new paragraph', () => {
        const root = mount('<p>x</p>|a<b>b</b>');
        const current = range(root);
        const block = blockAtCaret(root, current) as HTMLElement;
        expect(root.innerHTML).toBe('<p>x</p><p>a<b>b</b></p>');
        expect(block.contains(current.startContainer)).toBe(true);
        expect(current.startOffset).toBe(0);
    });

    it('moves a caret after loose nodes to the end of the new paragraph', () => {
        const root = mount('<p>x</p>a<b>b</b>|');
        const current = range(root);
        const block = blockAtCaret(root, current) as HTMLElement;
        expect(current.startContainer).toBe(block);
        expect(current.startOffset).toBe(2);
    });
});
