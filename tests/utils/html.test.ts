import { describe, expect, it } from 'vitest';
import {
    escapeHtml,
    getDetailedTextCounts,
    getPersistentHtml,
    getPersistentText,
    getTextCounts,
    insertAtSelection,
} from '../../src/utils/html';
import { caretAt, mount, selectedText } from '../helpers/editor';

const TRANSIENT = '<span data-erag-transient="true">ghost</span>';

describe('getPersistentHtml', () => {
    it('returns the HTML as is when nothing is transient', () => {
        const root = mount('<p>a <b>b</b></p>');
        expect(getPersistentHtml(root)).toBe('<p>a <b>b</b></p>');
    });

    it('drops transient elements without touching the live DOM', () => {
        const root = mount(`<p>keep${TRANSIENT}</p>`);
        expect(getPersistentHtml(root)).toBe('<p>keep</p>');
        expect(root.innerHTML).toBe(`<p>keep${TRANSIENT}</p>`);
    });
});

describe('getPersistentText', () => {
    it('returns the text content', () => {
        expect(getPersistentText(mount('<p>a</p><p>b</p>'))).toBe('ab');
    });

    it('leaves out transient text', () => {
        expect(getPersistentText(mount(`<p>keep${TRANSIENT}</p>`))).toBe('keep');
    });
});

describe('getTextCounts', () => {
    it('counts words and characters', () => {
        expect(getTextCounts(mount('<p>hello  big world</p>'))).toEqual({
            words: 3,
            characters: 16,
        });
    });

    it('returns zeros for empty content', () => {
        expect(getTextCounts(mount('<p> </p>'))).toEqual({ words: 0, characters: 0 });
    });

    it('treats non-breaking spaces as spaces when trimming characters', () => {
        expect(getTextCounts(mount('<p> ab </p>')).characters).toBe(2);
    });
});

describe('getDetailedTextCounts', () => {
    it.each([
        ['', { words: 0, charactersWithoutSpaces: 0, characters: 0 }],
        ['   ', { words: 0, charactersWithoutSpaces: 0, characters: 3 }],
        ['one two  three', { words: 3, charactersWithoutSpaces: 11, characters: 14 }],
        ['a b\nc', { words: 3, charactersWithoutSpaces: 3, characters: 5 }],
    ])('counts %j', (value, expected) => {
        expect(getDetailedTextCounts(value)).toEqual(expected);
    });
});

describe('escapeHtml', () => {
    it('escapes markup characters', () => {
        expect(escapeHtml('<b>"a" & \'b\'</b>')).toBe('&lt;b&gt;"a" &amp; \'b\'&lt;/b&gt;');
    });
});

describe('insertAtSelection', () => {
    it('inserts inline HTML at the caret and puts the caret after it', () => {
        const root = mount('<p>ab|cd</p>');
        expect(insertAtSelection(root, '<b>X</b>')).toBe(true);
        expect(root.innerHTML).toBe('<p>ab<b>X</b>cd</p>');
        const range = document.getSelection()!.getRangeAt(0);
        expect(range.collapsed).toBe(true);
        expect(range.startContainer).toBe(root.firstChild);
        expect(range.startOffset).toBe(2);
    });

    it('replaces the selected text', () => {
        const root = mount('<p>a[bc]d</p>');
        insertAtSelection(root, 'Z');
        expect(root.innerHTML).toBe('<p>aZd</p>');
    });

    it('appends at the end when the selection is outside the editor', () => {
        const outside = mount('<p>out|side</p>');
        const root = document.createElement('div');
        root.contentEditable = 'true';
        root.innerHTML = '<p>end</p>';
        outside.after(root);
        insertAtSelection(root, '<p>new</p>');
        expect(root.innerHTML).toBe('<p>end</p><p>new</p>');
        root.remove();
    });

    it('appends at the end when nothing is selected', () => {
        const root = mount('<p>end</p>');
        document.getSelection()!.removeAllRanges();
        insertAtSelection(root, 'X');
        expect(root.innerHTML).toBe('<p>end</p>X');
    });

    it('splits the paragraph when inserting a block inside it', () => {
        const root = mount('<p>ab|cd</p>');
        insertAtSelection(root, '<ul><li>x</li></ul>');
        expect(root.innerHTML).toBe('<p>ab</p><ul><li>x</li></ul><p>cd</p>');
    });

    it('puts the caret at the end of an inserted paragraph, before a trailing br', () => {
        const root = mount('<div>|</div>');
        insertAtSelection(root, '<p>text<br></p>');
        const paragraph = root.querySelector('p')!;
        const range = document.getSelection()!.getRangeAt(0);
        expect(range.startContainer).toBe(paragraph);
        expect(range.startOffset).toBe(1);
    });

    it('puts the caret after an inserted table', () => {
        const root = mount('<div>|</div>');
        insertAtSelection(root, '<table><tbody><tr><td>c</td></tr></tbody></table>');
        const range = document.getSelection()!.getRangeAt(0);
        expect(range.startContainer).toBe(root.firstChild);
        expect(range.startOffset).toBe(1);
    });

    it('selects nothing new for empty HTML', () => {
        const root = mount('<p>a[b]c</p>');
        expect(insertAtSelection(root, '')).toBe(true);
        expect(root.innerHTML).toBe('<p>ac</p>');
    });

    it('can insert at a caret placed by caretAt', () => {
        const root = mount('<p>ab</p>');
        caretAt(root.firstChild!.firstChild!, 1);
        insertAtSelection(root, '-');
        expect(root.textContent).toBe('a-b');
        expect(selectedText()).toBe('');
    });
});
