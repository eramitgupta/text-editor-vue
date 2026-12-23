import { describe, expect, it } from 'vitest';
import { pendingFormat } from '../../src/core/pending';
import { editorRange } from '../../src/core/selection';
import { applyInlineStyle } from '../../src/core/styles';
import { mount, selectedText } from '../helpers/editor';

describe('applyInlineStyle', () => {
    it('returns false without a selection in the editor', () => {
        const root = mount('<p>ab</p>');
        expect(applyInlineStyle(root, 'color', 'red')).toBe(false);
        expect(root.innerHTML).toBe('<p>ab</p>');
    });

    it('wraps the selection in a styled span', () => {
        const root = mount('<p>[ab]cd</p>');
        expect(applyInlineStyle(root, 'color', 'red')).toBe(true);
        expect(root.innerHTML).toBe('<p><span style="color: red;">ab</span>cd</p>');
        expect(selectedText()).toBe('ab');
    });

    it.each([
        ['background-color', 'yellow', 'background-color: yellow;'],
        ['font-family', 'serif', 'font-family: serif;'],
        ['font-size', '18px', 'font-size: 18px;'],
    ] as const)('sets %s', (property, value, css) => {
        const root = mount('<p>[ab]</p>');
        applyInlineStyle(root, property, value);
        expect(root.innerHTML).toBe(`<p><span style="${css}">ab</span></p>`);
    });

    it('styles each selected piece across blocks', () => {
        const root = mount('<p>a[b</p><p>c]d</p>');
        applyInlineStyle(root, 'color', 'red');
        expect(root.innerHTML).toBe(
            '<p>a<span style="color: red;">b</span></p><p><span style="color: red;">c</span>d</p>',
        );
    });

    it('reuses a span that wraps only the selected text', () => {
        const root = mount('<p><span style="font-size: 18px;">[ab]</span></p>');
        applyInlineStyle(root, 'color', 'red');
        expect(root.innerHTML).toBe('<p><span style="font-size: 18px; color: red;">ab</span></p>');
    });

    it('replaces an existing value of the same property', () => {
        const root = mount('<p><span style="color: blue;">[ab]</span></p>');
        applyInlineStyle(root, 'color', 'red');
        expect(root.innerHTML).toBe('<p><span style="color: red;">ab</span></p>');
    });

    it('splits a styled span around a selection that covers part of it', () => {
        const root = mount(
            '<p><span style="color: blue;">ab</span><span style="color: blue;">[cd]</span></p>',
        );
        applyInlineStyle(root, 'color', '');
        expect(root.innerHTML).toBe('<p><span style="color: blue;">ab</span>cd</p>');
    });

    it('removes the style and unwraps a span left without attributes', () => {
        const root = mount('<p><span style="color: red;">[ab]</span>cd</p>');
        expect(applyInlineStyle(root, 'color', '')).toBe(true);
        expect(root.innerHTML).toBe('<p>abcd</p>');
    });

    it('keeps other styles when removing one', () => {
        const root = mount('<p><span style="color: red; font-size: 18px;">[ab]</span></p>');
        applyInlineStyle(root, 'color', '');
        expect(root.innerHTML).toBe('<p><span style="font-size: 18px;">ab</span></p>');
    });

    it.each([
        ['color', '<font color="red">[ab]</font>'],
        ['font-family', '<font face="serif">[ab]</font>'],
    ] as const)('removes %s set by a legacy font element', (property, html) => {
        const root = mount(`<p>${html}</p>`);
        applyInlineStyle(root, property, '');
        expect(root.innerHTML).toBe('<p>ab</p>');
    });

    it('removes the style from a span nested inside formatting', () => {
        const root = mount('<p><span style="color: red;"><strong>[ab]</strong></span></p>');
        applyInlineStyle(root, 'color', '');
        expect(root.innerHTML).toBe('<p><strong>ab</strong></p>');
    });

    it('stores a pending style for a collapsed caret without changing the content', () => {
        const root = mount('<p>a|b</p>');
        expect(applyInlineStyle(root, 'color', 'red')).toBe(true);
        expect(root.innerHTML).toBe('<p>ab</p>');
        const pending = pendingFormat(root, editorRange(root));
        expect(pending?.styles.get('color')).toBe('red');
    });

    it('drops a pending style when the value is empty', () => {
        const root = mount('<p>a|b</p>');
        applyInlineStyle(root, 'color', 'red');
        applyInlineStyle(root, 'color', '');
        expect(pendingFormat(root, editorRange(root))?.styles.has('color')).toBe(false);
    });
});
