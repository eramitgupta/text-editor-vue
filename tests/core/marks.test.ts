import { describe, expect, it } from 'vitest';
import {
    insertWithPendingFormat,
    isMarkActive,
    isMarkName,
    tidySegments,
    toggleMark,
    type MarkName,
} from '../../src/core/marks';
import { ensurePendingFormat, pendingFormat } from '../../src/core/pending';
import { editorRange } from '../../src/core/selection';
import { mount, selectedText } from '../helpers/editor';

function rangeOf(root: HTMLElement): Range {
    const range = editorRange(root);
    if (!range) throw new Error('no range');
    return range;
}

describe('isMarkName', () => {
    it.each(['bold', 'italic', 'underline', 'strikethrough', 'superscript', 'subscript', 'code'])(
        'accepts %s',
        (name) => {
            expect(isMarkName(name)).toBe(true);
        },
    );

    it.each(['heading', 'link', 'Bold', ''])('rejects %j', (name) => {
        expect(isMarkName(name)).toBe(false);
    });
});

describe('isMarkActive', () => {
    it('is false without a selection in the editor', () => {
        const root = mount('<p><strong>ab</strong></p>');
        expect(isMarkActive(root, 'bold')).toBe(false);
    });

    it.each<[string, MarkName]>([
        ['<p><strong>a|b</strong></p>', 'bold'],
        ['<p><b>a|b</b></p>', 'bold'],
        ['<p><em>a|b</em></p>', 'italic'],
        ['<p><i>a|b</i></p>', 'italic'],
        ['<p><u>a|b</u></p>', 'underline'],
        ['<p><s>a|b</s></p>', 'strikethrough'],
        ['<p><strike>a|b</strike></p>', 'strikethrough'],
        ['<p><del>a|b</del></p>', 'strikethrough'],
        ['<p><sup>a|b</sup></p>', 'superscript'],
        ['<p><sub>a|b</sub></p>', 'subscript'],
        ['<p><code>a|b</code></p>', 'code'],
        ['<p><em><strong>a|b</strong></em></p>', 'italic'],
    ])('is true for a caret in %s', (html, name) => {
        expect(isMarkActive(mount(html), name)).toBe(true);
    });

    it('is false for a caret outside the mark', () => {
        expect(isMarkActive(mount('<p>a|b<strong>c</strong></p>'), 'bold')).toBe(false);
    });

    it('is true when every selected piece has the mark', () => {
        const root = mount('<p><strong>[a</strong><em><strong>b]</strong></em></p>');
        expect(isMarkActive(root, 'bold')).toBe(true);
    });

    it('is false when only part of the selection has the mark', () => {
        const root = mount('<p>[a<strong>b]</strong></p>');
        expect(isMarkActive(root, 'bold')).toBe(false);
    });

    it('follows a pending mark at the caret', () => {
        const root = mount('<p>a|b</p>');
        ensurePendingFormat(root, rangeOf(root)).add.add('bold');
        expect(isMarkActive(root, 'bold')).toBe(true);
    });

    it('follows a pending removal at the caret', () => {
        const root = mount('<p><strong>a|b</strong></p>');
        ensurePendingFormat(root, rangeOf(root)).remove.add('bold');
        expect(isMarkActive(root, 'bold')).toBe(false);
    });
});

describe('toggleMark', () => {
    it('returns false without a selection in the editor', () => {
        const root = mount('<p>ab</p>');
        expect(toggleMark(root, 'bold')).toBe(false);
        expect(root.innerHTML).toBe('<p>ab</p>');
    });

    it.each<[MarkName, string]>([
        ['bold', '<p><strong>ab</strong>cd</p>'],
        ['italic', '<p><em>ab</em>cd</p>'],
        ['underline', '<p><u>ab</u>cd</p>'],
        ['strikethrough', '<p><s>ab</s>cd</p>'],
        ['superscript', '<p><sup>ab</sup>cd</p>'],
        ['subscript', '<p><sub>ab</sub>cd</p>'],
        ['code', '<p><code>ab</code>cd</p>'],
    ])('wraps the selection for %s', (name, expected) => {
        const root = mount('<p>[ab]cd</p>');
        expect(toggleMark(root, name)).toBe(true);
        expect(root.innerHTML).toBe(expected);
        expect(selectedText()).toBe('ab');
    });

    it('wraps each selected piece across blocks', () => {
        const root = mount('<p>a[b</p><p>c]d</p>');
        toggleMark(root, 'bold');
        expect(root.innerHTML).toBe('<p>a<strong>b</strong></p><p><strong>c</strong>d</p>');
        expect(selectedText()).toBe('bc');
    });

    it('removes the mark when the whole selection has it', () => {
        const root = mount('<p><strong>[ab]</strong>cd</p>');
        toggleMark(root, 'bold');
        expect(root.innerHTML).toBe('<p>abcd</p>');
        expect(selectedText()).toBe('ab');
    });

    it('removes legacy forms of the mark', () => {
        const root = mount('<p><b>[ab]</b></p>');
        toggleMark(root, 'bold');
        expect(root.innerHTML).toBe('<p>ab</p>');
    });

    it('splits the mark around a selection that covers part of it', () => {
        const root = mount('<p><strong>ab</strong><strong>[cd]</strong><strong>ef</strong></p>');
        toggleMark(root, 'bold');
        expect(root.innerHTML).toBe('<p><strong>ab</strong>cd<strong>ef</strong></p>');
    });

    it('marks the whole selection when only part of it has the mark, joining wrappers', () => {
        const root = mount('<p>[a<strong>b]</strong></p>');
        toggleMark(root, 'bold');
        expect(root.innerHTML).toBe('<p><strong>ab</strong></p>');
    });

    it('keeps other marks while removing one', () => {
        const root = mount('<p><em><strong>[ab]</strong></em></p>');
        toggleMark(root, 'bold');
        expect(root.innerHTML).toBe('<p><em>ab</em></p>');
    });

    it.each<[MarkName, string, string]>([
        ['superscript', '<p><sub>[ab]</sub></p>', '<p><sup>ab</sup></p>'],
        ['subscript', '<p><sup>[ab]</sup></p>', '<p><sub>ab</sub></p>'],
    ])('makes %s replace its opposite', (name, html, expected) => {
        const root = mount(html);
        toggleMark(root, name);
        expect(root.innerHTML).toBe(expected);
    });

    it('wraps an atom as a whole', () => {
        const root = mount('<p>[<span contenteditable="false">@x</span>]</p>');
        toggleMark(root, 'italic');
        expect(root.querySelector('em > span[contenteditable="false"]')).not.toBeNull();
    });

    it('stores a pending mark for a collapsed caret without changing the content', () => {
        const root = mount('<p>a|b</p>');
        expect(toggleMark(root, 'bold')).toBe(true);
        expect(root.innerHTML).toBe('<p>ab</p>');
        expect(isMarkActive(root, 'bold')).toBe(true);
        expect([...(pendingFormat(root, rangeOf(root))?.add ?? [])]).toEqual(['bold']);
    });

    it('stores a pending removal for a caret inside the mark', () => {
        const root = mount('<p><strong>a|b</strong></p>');
        toggleMark(root, 'bold');
        expect(isMarkActive(root, 'bold')).toBe(false);
        expect([...(pendingFormat(root, rangeOf(root))?.remove ?? [])]).toEqual(['bold']);
    });

    it('cancels a pending mark when toggled twice', () => {
        const root = mount('<p>a|b</p>');
        toggleMark(root, 'bold');
        toggleMark(root, 'bold');
        const pending = pendingFormat(root, rangeOf(root));
        expect(pending?.add.size).toBe(0);
        expect(pending?.remove.size).toBe(0);
        expect(isMarkActive(root, 'bold')).toBe(false);
    });

    it('drops the pending opposite of superscript at a caret', () => {
        const root = mount('<p><sub>a|b</sub></p>');
        toggleMark(root, 'superscript');
        const pending = pendingFormat(root, rangeOf(root));
        expect([...(pending?.add ?? [])]).toEqual(['superscript']);
        expect([...(pending?.remove ?? [])]).toEqual(['subscript']);
    });
});

describe('tidySegments', () => {
    it('joins split wrappers and drops empty ones', () => {
        const root = mount('<p><strong>a</strong><em></em><strong>b</strong></p>');
        const [first, second] = [...root.querySelectorAll('strong')].map(
            (strong) => strong.firstChild as Text,
        );
        tidySegments(root, [first as Text, second as Text]);
        expect(root.innerHTML).toBe('<p><strong>ab</strong></p>');
    });

    it('selects the segments', () => {
        const root = mount('<p>a<strong>b</strong>c</p>');
        const paragraph = root.querySelector('p') as HTMLElement;
        tidySegments(root, [paragraph.firstChild as Text, root.querySelector('strong') as Node]);
        expect(selectedText()).toBe('ab');
    });

    it('does nothing for no segments', () => {
        const root = mount('<p><strong>a</strong><strong>b</strong></p>');
        tidySegments(root, []);
        expect(root.innerHTML).toBe('<p><strong>a</strong><strong>b</strong></p>');
    });
});

describe('insertWithPendingFormat', () => {
    it('returns false when nothing is pending', () => {
        const root = mount('<p>a|b</p>');
        expect(insertWithPendingFormat(root, 'x')).toBe(false);
        expect(root.innerHTML).toBe('<p>ab</p>');
    });

    it('returns false without a selection in the editor', () => {
        const root = mount('<p>ab</p>');
        expect(insertWithPendingFormat(root, 'x')).toBe(false);
    });

    it('keeps a typed space visible at the end of the new mark', () => {
        const root = mount('<p>gamma|</p>');
        ensurePendingFormat(root, rangeOf(root)).add.add('bold');
        expect(insertWithPendingFormat(root, ' ')).toBe(true);
        expect(root.innerHTML).toBe('<p>gamma<strong>&nbsp;</strong></p>');
    });

    it('keeps a space after another space visible', () => {
        const root = mount('<p>a |</p>');
        ensurePendingFormat(root, rangeOf(root)).add.add('bold');
        expect(insertWithPendingFormat(root, ' b')).toBe(true);
        expect(root.innerHTML).toBe('<p>a <strong>&nbsp;b</strong></p>');
    });

    it('leaves spaces between words as they are', () => {
        const root = mount('<p>a|</p>');
        ensurePendingFormat(root, rangeOf(root)).add.add('bold');
        expect(insertWithPendingFormat(root, 'x y')).toBe(true);
        expect(root.innerHTML).toBe('<p>a<strong>x y</strong></p>');
    });

    it('wraps the text in added marks', () => {
        const root = mount('<p>a|b</p>');
        toggleMark(root, 'bold');
        toggleMark(root, 'italic');
        expect(insertWithPendingFormat(root, 'x')).toBe(true);
        expect(root.querySelector('p')?.textContent).toBe('axb');
        const inserted = root.querySelector('p > *');
        expect(inserted?.textContent).toBe('x');
        expect(inserted?.querySelector('strong, em')).not.toBeNull();
        expect(root.querySelectorAll('strong').length).toBe(1);
        expect(root.querySelectorAll('em').length).toBe(1);
    });

    it('splits a removed mark away from the caret', () => {
        const root = mount('<p><strong>a|b</strong></p>');
        toggleMark(root, 'bold');
        insertWithPendingFormat(root, 'x');
        expect(root.innerHTML).toBe('<p><strong>a</strong>x<strong>b</strong></p>');
    });

    it('drops the mark left empty after removal at its end', () => {
        const root = mount('<p><strong>|ab</strong></p>');
        toggleMark(root, 'bold');
        insertWithPendingFormat(root, 'x');
        expect(root.innerHTML).toBe('<p>x<strong>ab</strong></p>');
    });

    it('keeps marks already at the caret without nesting them again', () => {
        const root = mount('<p><em>a|b</em></p>');
        toggleMark(root, 'bold');
        insertWithPendingFormat(root, 'x');
        expect(root.querySelectorAll('em').length).toBe(1);
        expect(root.querySelector('em strong')?.textContent).toBe('x');
        expect(root.textContent).toBe('axb');
    });

    it('wraps the text in a span carrying pending styles', () => {
        const root = mount('<p>a|b</p>');
        ensurePendingFormat(root, rangeOf(root)).styles.set('color', 'red');
        insertWithPendingFormat(root, 'x');
        expect(root.innerHTML).toBe('<p>a<span style="color: red;">x</span>b</p>');
    });

    it('clears the pending format and puts the caret after the text', () => {
        const root = mount('<p>a|b</p>');
        toggleMark(root, 'bold');
        insertWithPendingFormat(root, 'xy');
        const range = rangeOf(root);
        expect(range.collapsed).toBe(true);
        expect(range.startContainer.textContent).toBe('xy');
        expect(range.startOffset).toBe(2);
        expect(pendingFormat(root, range)).toBeNull();
    });
});
