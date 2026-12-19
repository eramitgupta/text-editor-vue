import { describe, expect, it } from 'vitest';
import { deleteSelection, handleBeforeInput, insertText, splitBlock } from '../../src/core';
import { caretAt, mount } from './editor';

describe('insertText', () => {
    it('replaces the selection', () => {
        const root = mount('<p>a[bc]d</p>');
        insertText(root, 'X');
        expect(root.innerHTML).toBe('<p>aXd</p>');
    });

    it('starts a paragraph in an empty editor', () => {
        const root = mount('');
        caretAt(root, 0);
        insertText(root, 'hi');
        expect(root.innerHTML).toBe('<p>hi</p>');
    });

    it('drops the placeholder break of an empty block', () => {
        const root = mount('<p><br></p>');
        caretAt(root.firstChild as Node, 0);
        insertText(root, 'a');
        expect(root.innerHTML).toBe('<p>a</p>');
    });
});

describe('deleteSelection', () => {
    it('joins the blocks the selection spans', () => {
        const root = mount('<p>a[b</p><p>c]d</p>');
        deleteSelection(root);
        expect(root.innerHTML).toBe('<p>ad</p>');
    });

    it('removes a list left empty', () => {
        const root = mount('<p>a[b</p><ul><li>c]</li></ul>');
        deleteSelection(root);
        expect(root.innerHTML).toBe('<p>a</p>');
    });
});

describe('splitBlock', () => {
    it('splits a paragraph at the caret', () => {
        const root = mount('<p>ab|cd</p>');
        splitBlock(root);
        expect(root.innerHTML).toBe('<p>ab</p><p>cd</p>');
        expect(document.getSelection()?.getRangeAt(0).startContainer.textContent).toBe('cd');
    });

    it('starts a paragraph after a heading', () => {
        const root = mount('<h2>ab|</h2>');
        splitBlock(root);
        expect(root.innerHTML).toBe('<h2>ab</h2><p><br></p>');
    });

    it('carries inline formatting into the new block', () => {
        const root = mount('<p><strong>a|b</strong></p>');
        splitBlock(root);
        expect(root.innerHTML).toBe('<p><strong>a</strong></p><p><strong>b</strong></p>');
    });

    it('adds a list item', () => {
        const root = mount('<ul><li>a|</li></ul>');
        splitBlock(root);
        expect(root.innerHTML).toBe('<ul><li>a</li><li><br></li></ul>');
    });

    it('leaves the list from an empty item', () => {
        const root = mount('<ul><li>a</li><li><br></li></ul>');
        caretAt(root.querySelectorAll('li')[1] as Node, 0);
        splitBlock(root);
        expect(root.innerHTML).toBe('<ul><li>a</li></ul><p><br></p>');
    });

    it('adds a line break inside a table cell', () => {
        const root = mount('<table><tbody><tr><td>a|</td></tr></tbody></table>');
        splitBlock(root);
        expect(root.querySelector('td')?.innerHTML).toBe('a<br><br>');
    });
});

describe('handleBeforeInput', () => {
    it('handles Enter itself', () => {
        const root = mount('<p>a|</p>');
        const event = new InputEvent('beforeinput', {
            inputType: 'insertParagraph',
            cancelable: true,
        });
        expect(handleBeforeInput(root, event)).toBe(true);
        expect(event.defaultPrevented).toBe(true);
        expect(root.innerHTML).toBe('<p>a</p><p><br></p>');
    });

    it('leaves ordinary typing to the browser', () => {
        const root = mount('<p>a|</p>');
        const event = new InputEvent('beforeinput', {
            inputType: 'insertText',
            data: 'b',
            cancelable: true,
        });
        expect(handleBeforeInput(root, event)).toBe(false);
        expect(event.defaultPrevented).toBe(false);
    });
});
