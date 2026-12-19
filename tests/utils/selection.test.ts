import { describe, expect, it } from 'vitest';
import {
    elementPath,
    isSelectionInside,
    placeCaretAfterAtom,
    restoreSelection,
    restoreSelectionPath,
    saveSelection,
    selectionElement,
    selectionPath,
    selectNodeContents,
} from '../../src/utils/selection';
import { mount, selectedText } from '../helpers/editor';

function currentRange(): Range {
    return document.getSelection()!.getRangeAt(0);
}

describe('saveSelection', () => {
    it('returns a copy of the range inside the root', () => {
        const root = mount('<p>a[bc]d</p>');
        const saved = saveSelection(root);
        expect(saved?.toString()).toBe('bc');
        expect(saved).not.toBe(currentRange());
    });

    it('returns null when the selection is outside the root', () => {
        mount('<p>a[b]c</p>');
        const other = mount('<p>x</p>');
        expect(saveSelection(other)).toBeNull();
    });

    it('returns null when nothing is selected', () => {
        const root = mount('<p>x</p>');
        expect(saveSelection(root)).toBeNull();
    });
});

describe('isSelectionInside', () => {
    it('is true for a selection in the root', () => {
        expect(isSelectionInside(mount('<p>a|b</p>'))).toBe(true);
    });

    it('is false for a selection elsewhere, no selection or no root', () => {
        mount('<p>a|b</p>');
        expect(isSelectionInside(mount('<p>x</p>'))).toBe(false);
        expect(isSelectionInside(null)).toBe(false);
        document.getSelection()!.removeAllRanges();
        expect(isSelectionInside(mount('<p>y</p>'))).toBe(false);
    });
});

describe('restoreSelection', () => {
    it('selects the saved range again', () => {
        const root = mount('<p>a[bc]d</p>');
        const saved = saveSelection(root);
        document.getSelection()!.removeAllRanges();
        expect(restoreSelection(saved, root)).toBe(true);
        expect(selectedText()).toBe('bc');
    });

    it('fails for a missing range', () => {
        expect(restoreSelection(null, mount('<p>x</p>'))).toBe(false);
    });

    it('fails for a range outside the root', () => {
        const other = mount('<p>a[b]c</p>');
        const range = saveSelection(other);
        expect(restoreSelection(range, mount('<p>x</p>'))).toBe(false);
    });

    it('fails for a root that is no longer in the document', () => {
        const root = mount('<p>a[b]c</p>');
        const range = saveSelection(root);
        root.remove();
        expect(restoreSelection(range, root)).toBe(false);
    });
});

describe('selectionElement', () => {
    it('returns the element holding the caret', () => {
        const root = mount('<p><b>bo|ld</b></p>');
        expect(selectionElement(root)?.tagName).toBe('B');
    });

    it('returns null when the caret is outside the root', () => {
        mount('<p>a|b</p>');
        expect(selectionElement(mount('<p>x</p>'))).toBeNull();
    });
});

describe('elementPath', () => {
    it('lists the tags from the root down to the caret', () => {
        const root = mount('<ul><li><b>i|tem</b></li></ul>');
        expect(elementPath(root)).toBe('ul > li > b');
    });

    it('falls back to p when there is no path', () => {
        expect(elementPath(mount('<p>x</p>'))).toBe('p');
    });
});

describe('placeCaretAfterAtom', () => {
    it('adds a non-breaking space after the atom and puts the caret after it', () => {
        const root = mount('<p><span>@a</span></p>');
        const atom = root.querySelector('span')!;
        const range = document.createRange();
        placeCaretAfterAtom(range, atom);
        expect(root.innerHTML).toBe('<p><span>@a</span>&nbsp;</p>');
        expect(range.collapsed).toBe(true);
        expect(range.startContainer).toBe(root.firstChild);
        expect(range.startOffset).toBe(2);
    });

    it.each([' rest', ' rest'])('reuses whitespace that already follows (%j)', (after) => {
        const root = mount('<p><span>@a</span></p>');
        const atom = root.querySelector('span')!;
        atom.after(after);
        const range = document.createRange();
        placeCaretAfterAtom(range, atom);
        expect(root.querySelector('p')!.childNodes.length).toBe(2);
        expect(range.startContainer).toBe(atom.nextSibling);
        expect(range.startOffset).toBe(1);
    });
});

describe('selectNodeContents', () => {
    it('selects all children of the node', () => {
        const root = mount('<p>one <b>two</b></p>');
        expect(selectNodeContents(root.firstChild)).toBe(true);
        expect(selectedText()).toBe('one two');
    });

    it('fails for null', () => {
        expect(selectNodeContents(null)).toBe(false);
    });
});

describe('selectionPath / restoreSelectionPath', () => {
    it('restores the selection after the HTML is replaced', () => {
        const root = mount('<p>one</p><p>t[wo <b>thr]ee</b></p>');
        const path = selectionPath(root);
        expect(path).toEqual({ anchor: [1, 0], anchorOffset: 1, focus: [1, 1, 0], focusOffset: 3 });
        const html = root.innerHTML;
        root.innerHTML = html;
        restoreSelectionPath(root, path);
        expect(selectedText()).toBe('wo thr');
    });

    it('returns null when the selection is outside the root', () => {
        mount('<p>a|b</p>');
        expect(selectionPath(mount('<p>x</p>'))).toBeNull();
    });

    it('returns null when nothing is selected', () => {
        const root = mount('<p>x</p>');
        expect(selectionPath(root)).toBeNull();
    });

    it.each([
        [
            'a path that no longer exists',
            { anchor: [5], anchorOffset: 0, focus: [5], focusOffset: 0 },
        ],
        [
            'an offset past the end',
            { anchor: [0, 0], anchorOffset: 99, focus: [0, 0], focusOffset: 99 },
        ],
        ['no path', null],
    ])('puts the caret at the end for %s', (_, path) => {
        const root = mount('<p>ab</p><p>cd</p>');
        restoreSelectionPath(root, path);
        const range = currentRange();
        expect(range.collapsed).toBe(true);
        expect(range.startContainer).toBe(root);
        expect(range.startOffset).toBe(2);
    });
});
