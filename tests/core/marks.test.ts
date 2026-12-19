import { describe, expect, it } from 'vitest';
import { insertText, isMarkActive, toggleMark } from '../../src/core';
import { mount, selectedText } from './editor';

describe('toggleMark', () => {
    it('wraps the selected text in the mark', () => {
        const root = mount('<p>a[bc]d</p>');
        toggleMark(root, 'bold');
        expect(root.innerHTML).toBe('<p>a<strong>bc</strong>d</p>');
        expect(selectedText()).toBe('bc');
    });

    it('removes the mark when the whole selection has it', () => {
        const root = mount('<p>a<strong>[bc]</strong>d</p>');
        toggleMark(root, 'bold');
        expect(root.innerHTML).toBe('<p>abcd</p>');
    });

    it('removes the mark from part of a marked run only', () => {
        const root = mount('<p><strong>a[b]c</strong></p>');
        toggleMark(root, 'bold');
        expect(root.innerHTML).toBe('<p><strong>a</strong>b<strong>c</strong></p>');
    });

    it('keeps other marks when one is removed', () => {
        const root = mount('<p><strong>a<em>[b]</em></strong></p>');
        toggleMark(root, 'bold');
        expect(root.innerHTML).toBe('<p><strong>a</strong><em>b</em></p>');
    });

    it('marks text across blocks without joining them', () => {
        const root = mount('<p>a[b</p><p>c]d</p>');
        toggleMark(root, 'italic');
        expect(root.innerHTML).toBe('<p>a<em>b</em></p><p><em>c</em>d</p>');
    });

    it('joins neighbouring marks of the same kind', () => {
        const root = mount('<p><strong>a</strong>[b]</p>');
        toggleMark(root, 'bold');
        expect(root.innerHTML).toBe('<p><strong>ab</strong></p>');
    });

    it('replaces subscript with superscript', () => {
        const root = mount('<p><sub>[x]</sub></p>');
        toggleMark(root, 'superscript');
        expect(root.innerHTML).toBe('<p><sup>x</sup></p>');
    });

    it('writes strikethrough as <s>', () => {
        const root = mount('<p>[x]</p>');
        toggleMark(root, 'strikethrough');
        expect(root.innerHTML).toBe('<p><s>x</s></p>');
    });
});

describe('isMarkActive', () => {
    it('counts older tags such as <b> as the mark', () => {
        const root = mount('<p><b>[x]</b></p>');
        expect(isMarkActive(root, 'bold')).toBe(true);
    });

    it('is false when only part of the selection has the mark', () => {
        const root = mount('<p><strong>[a</strong>b]</p>');
        expect(isMarkActive(root, 'bold')).toBe(false);
    });

    it('does not count code inside a code block as inline code', () => {
        const root = mount('<pre><code>[x]</code></pre>');
        expect(isMarkActive(root, 'code')).toBe(false);
    });
});

describe('pending marks at a caret', () => {
    it('applies the mark to the next typed text', () => {
        const root = mount('<p>ab|</p>');
        toggleMark(root, 'bold');
        expect(root.innerHTML).toBe('<p>ab</p>');
        expect(isMarkActive(root, 'bold')).toBe(true);
        insertText(root, 'X');
        expect(root.innerHTML).toBe('<p>ab<strong>X</strong></p>');
    });

    it('types outside a mark that was turned off', () => {
        const root = mount('<p><strong>ab|</strong></p>');
        toggleMark(root, 'bold');
        insertText(root, 'X');
        expect(root.innerHTML).toBe('<p><strong>ab</strong>X</p>');
    });

    it('is dropped once the caret moves', () => {
        const root = mount('<p>ab|c</p>');
        toggleMark(root, 'bold');
        const text = root.querySelector('p')?.firstChild as Text;
        const range = document.createRange();
        range.setStart(text, 0);
        document.getSelection()?.removeAllRanges();
        document.getSelection()?.addRange(range);
        expect(isMarkActive(root, 'bold')).toBe(false);
    });
});
