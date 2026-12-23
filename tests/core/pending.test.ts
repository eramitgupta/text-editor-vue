import { describe, expect, it } from 'vitest';
import { clearPendingFormat, ensurePendingFormat, pendingFormat } from '../../src/core/pending';
import { editorRange } from '../../src/core/selection';
import { caretAt, mount } from '../helpers/editor';

function rangeOf(root: HTMLElement): Range {
    const range = editorRange(root);
    if (!range) throw new Error('no range');
    return range;
}

describe('pendingFormat', () => {
    it('is null when nothing is pending', () => {
        const root = mount('<p>a|b</p>');
        expect(pendingFormat(root, rangeOf(root))).toBeNull();
    });

    it('returns the pending format while the caret stays put', () => {
        const root = mount('<p>a|b</p>');
        const pending = ensurePendingFormat(root, rangeOf(root));
        expect(pendingFormat(root, rangeOf(root))).toBe(pending);
    });

    it('drops the pending format once the caret moves', () => {
        const root = mount('<p>a|b</p>');
        ensurePendingFormat(root, rangeOf(root));
        caretAt(root.querySelector('p')?.firstChild as Text, 2);
        expect(pendingFormat(root, rangeOf(root))).toBeNull();
        caretAt(root.querySelector('p')?.firstChild as Text, 1);
        expect(pendingFormat(root, rangeOf(root))).toBeNull();
    });

    it('drops the pending format for a non-collapsed range', () => {
        const root = mount('<p>a|b</p>');
        ensurePendingFormat(root, rangeOf(root));
        const range = document.createRange();
        range.setStart(root.querySelector('p')?.firstChild as Text, 1);
        range.setEnd(root.querySelector('p')?.firstChild as Text, 2);
        expect(pendingFormat(root, range)).toBeNull();
    });

    it('drops the pending format for a null range', () => {
        const root = mount('<p>a|b</p>');
        ensurePendingFormat(root, rangeOf(root));
        expect(pendingFormat(root, null)).toBeNull();
        expect(pendingFormat(root, rangeOf(root))).toBeNull();
    });

    it('keeps formats of different roots apart', () => {
        const first = mount('<p>a|b</p>');
        const pending = ensurePendingFormat(first, rangeOf(first));
        const second = mount('<p>c|d</p>');
        expect(pendingFormat(second, rangeOf(second))).toBeNull();
        caretAt(first.querySelector('p')?.firstChild as Text, 1);
        expect(pendingFormat(first, rangeOf(first))).toBe(pending);
    });
});

describe('ensurePendingFormat', () => {
    it('creates an empty format at the caret', () => {
        const root = mount('<p>a|b</p>');
        const pending = ensurePendingFormat(root, rangeOf(root));
        expect(pending.node).toBe(root.querySelector('p')?.firstChild);
        expect(pending.offset).toBe(1);
        expect(pending.add.size).toBe(0);
        expect(pending.remove.size).toBe(0);
        expect(pending.styles.size).toBe(0);
    });

    it('reuses the format while the caret stays put', () => {
        const root = mount('<p>a|b</p>');
        const pending = ensurePendingFormat(root, rangeOf(root));
        pending.add.add('bold');
        expect(ensurePendingFormat(root, rangeOf(root))).toBe(pending);
    });

    it('starts over once the caret moved', () => {
        const root = mount('<p>a|b</p>');
        const pending = ensurePendingFormat(root, rangeOf(root));
        caretAt(root.querySelector('p')?.firstChild as Text, 2);
        const next = ensurePendingFormat(root, rangeOf(root));
        expect(next).not.toBe(pending);
        expect(next.offset).toBe(2);
    });
});

describe('clearPendingFormat', () => {
    it('removes the pending format', () => {
        const root = mount('<p>a|b</p>');
        ensurePendingFormat(root, rangeOf(root));
        clearPendingFormat(root);
        expect(pendingFormat(root, rangeOf(root))).toBeNull();
    });
});
