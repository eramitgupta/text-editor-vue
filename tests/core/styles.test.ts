import { describe, expect, it } from 'vitest';
import { applyInlineStyle, insertText } from '../../src/core';
import { mount } from './editor';

describe('applyInlineStyle', () => {
    it('wraps the selection in a styled span', () => {
        const root = mount('<p>a[b]c</p>');
        applyInlineStyle(root, 'color', 'red');
        expect(root.innerHTML).toBe('<p>a<span style="color: red;">b</span>c</p>');
    });

    it('replaces a colour instead of nesting spans', () => {
        const root = mount('<p><span style="color: red;">[abc]</span></p>');
        applyInlineStyle(root, 'color', 'blue');
        expect(root.innerHTML).toBe('<p><span style="color: blue;">abc</span></p>');
    });

    it('removes the style from the selected part when the value is empty', () => {
        const root = mount('<p><span style="color: red;">a[b]c</span></p>');
        applyInlineStyle(root, 'color', '');
        expect(root.innerHTML).toBe(
            '<p><span style="color: red;">a</span>b<span style="color: red;">c</span></p>',
        );
    });

    it('keeps other styles on the span when one is removed', () => {
        const root = mount('<p><span style="color: red; font-size: 20px;">[a]</span></p>');
        applyInlineStyle(root, 'color', '');
        expect(root.innerHTML).toBe('<p><span style="font-size: 20px;">a</span></p>');
    });

    it('removes a legacy <font> colour', () => {
        const root = mount('<p><font color="red">[a]</font></p>');
        applyInlineStyle(root, 'color', '');
        expect(root.innerHTML).toBe('<p>a</p>');
    });

    it('applies a style chosen at the caret to the next typed text', () => {
        const root = mount('<p>a|</p>');
        applyInlineStyle(root, 'font-size', '20px');
        insertText(root, 'b');
        expect(root.innerHTML).toBe('<p>a<span style="font-size: 20px;">b</span></p>');
    });
});
