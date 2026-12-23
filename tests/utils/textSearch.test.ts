import { describe, expect, it } from 'vitest';
import {
    buildTextIndex,
    rangeFromTextIndex,
    selectRange,
    textIndexOffset,
} from '../../src/utils/textSearch';
import { mount, selectedText } from '../helpers/editor';

describe('buildTextIndex', () => {
    it('joins inline text without separators', () => {
        const index = buildTextIndex(mount('<p>he<b>ll</b>o</p>'));
        expect(index.text).toBe('hello');
        expect(index.entries.map((entry) => entry.start)).toEqual([0, 2, 4]);
    });

    it('separates text in different blocks', () => {
        const index = buildTextIndex(mount('<p>one</p><p>two</p><ul><li>three</li></ul>'));
        expect(index.text).toBe('one\u0000two\u0000three');
    });

    it('separates table cells', () => {
        const index = buildTextIndex(
            mount('<table><tbody><tr><td>a</td><td>b</td></tr></tbody></table>'),
        );
        expect(index.text).toBe('a\u0000b');
    });

    it('separates text directly in the root from a following block', () => {
        expect(buildTextIndex(mount('loose<p>para</p>')).text).toBe('loose\u0000para');
    });

    it('returns an empty index for empty content', () => {
        expect(buildTextIndex(mount(''))).toEqual({ text: '', entries: [] });
    });
});

describe('textIndexOffset', () => {
    it('maps a point in a text node to its offset in the index', () => {
        const root = mount('<p>ab</p><p>cd</p>');
        const index = buildTextIndex(root);
        const second = root.lastElementChild?.firstChild as Text;
        expect(textIndexOffset(index, second, 1)).toBe(index.text.indexOf('d'));
    });

    it('returns -1 for a point outside the indexed text', () => {
        const root = mount('<p>ab</p>');
        expect(textIndexOffset(buildTextIndex(root), root, 0)).toBe(-1);
    });
});

describe('rangeFromTextIndex', () => {
    it('maps offsets inside one text node', () => {
        const root = mount('<p>hello world</p>');
        const range = rangeFromTextIndex(buildTextIndex(root), 6, 11);
        expect(range?.toString()).toBe('world');
    });

    it('maps offsets across inline elements', () => {
        const root = mount('<p>he<b>ll</b>o there</p>');
        const index = buildTextIndex(root);
        const start = index.text.indexOf('ello');
        expect(rangeFromTextIndex(index, start, start + 4)?.toString()).toBe('ello');
    });

    it('maps offsets in a later block', () => {
        const root = mount('<p>one</p><p>two</p>');
        const index = buildTextIndex(root);
        const start = index.text.indexOf('two');
        const range = rangeFromTextIndex(index, start, start + 3);
        expect(range?.toString()).toBe('two');
        expect(range?.startContainer).toBe(root.lastChild!.firstChild);
    });

    it('returns null for an empty index', () => {
        expect(rangeFromTextIndex({ text: '', entries: [] }, 0, 1)).toBeNull();
    });
});

describe('selectRange', () => {
    it('makes the range the document selection', () => {
        const root = mount('<p>hello world</p>');
        const range = rangeFromTextIndex(buildTextIndex(root), 0, 5)!;
        selectRange(range);
        expect(selectedText()).toBe('hello');
    });
});
