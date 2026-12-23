import { describe, expect, it } from 'vitest';
import { clearFormatting } from '../../src/core/clear';
import { ensurePendingFormat, pendingFormat } from '../../src/core/pending';
import { editorRange } from '../../src/core/selection';
import { mount, selectedText } from '../helpers/editor';

describe('clearFormatting', () => {
    it('removes inline formatting from the selection only', () => {
        const root = mount('<p><strong>a[b</strong> <em>c]d</em></p>');
        expect(clearFormatting(root)).toBe(true);
        expect(root.innerHTML).toBe('<p><strong>a</strong>b c<em>d</em></p>');
    });

    it('keeps the cleared text selected', () => {
        const root = mount('<p><i>x</i><b>[a]</b><i>y</i></p>');
        clearFormatting(root);
        expect(root.innerHTML).toBe('<p><i>x</i>a<i>y</i></p>');
        expect(selectedText()).toBe('a');
    });

    it('removes nested wrappers and styled spans', () => {
        const root = mount('<p>[<b><i><u>a</u></i></b><span style="color: red;">b</span>]</p>');
        expect(clearFormatting(root)).toBe(true);
        expect(root.innerHTML).toBe('<p>ab</p>');
    });

    it('removes links the selection touches, keeping their text', () => {
        const root = mount('<p>[<a href="/x">ab</a> c]</p>');
        expect(clearFormatting(root)).toBe(true);
        expect(root.innerHTML).toBe('<p>ab c</p>');
    });

    it('keeps atoms such as mentions', () => {
        const root = mount('<p>[<b>a<span contenteditable="false">@x</span></b>]</p>');
        clearFormatting(root);
        expect(root.innerHTML).toBe('<p>a<span contenteditable="false">@x</span></p>');
    });

    it.each(['h1', 'h3', 'pre', 'blockquote'])('turns a %s into a paragraph', (tag) => {
        const root = mount(`<${tag}>a|b</${tag}>`);
        expect(clearFormatting(root)).toBe(true);
        expect(root.innerHTML).toBe('<p>ab</p>');
    });

    it('turns every selected heading into a paragraph', () => {
        const root = mount('<h1>[ab</h1><h2>cd]</h2>');
        expect(clearFormatting(root)).toBe(true);
        expect(root.innerHTML).toBe('<p>ab</p><p>cd</p>');
        expect(selectedText()).toBe('abcd');
    });

    it('keeps list items in their list', () => {
        const root = mount('<ul><li><b>[a]</b></li></ul>');
        expect(clearFormatting(root)).toBe(true);
        expect(root.innerHTML).toBe('<ul><li>a</li></ul>');
    });

    it('does not rename a heading inside a list item', () => {
        const root = mount('<ul><li><h2>a|</h2></li></ul>');
        expect(clearFormatting(root)).toBe(false);
        expect(root.innerHTML).toBe('<ul><li><h2>a</h2></li></ul>');
    });

    it('leaves inline formatting around a collapsed caret', () => {
        const root = mount('<p><b>a|b</b></p>');
        expect(clearFormatting(root)).toBe(false);
        expect(root.innerHTML).toBe('<p><b>ab</b></p>');
    });

    it('drops a pending format', () => {
        const root = mount('<p>a|b</p>');
        const range = editorRange(root) as Range;
        ensurePendingFormat(root, range).add.add('bold');
        clearFormatting(root);
        expect(pendingFormat(root, editorRange(root))).toBeNull();
    });

    it('returns false when there is nothing to clear', () => {
        const root = mount('<p>[ab]</p>');
        expect(clearFormatting(root)).toBe(false);
        expect(root.innerHTML).toBe('<p>ab</p>');
    });

    it('returns false without a selection in the editor', () => {
        const root = mount('<h1><b>a</b></h1>');
        expect(clearFormatting(root)).toBe(false);
        expect(root.innerHTML).toBe('<h1><b>a</b></h1>');
    });
});
