import { describe, expect, it, vi } from 'vitest';
import {
    createMergeTagElement,
    detectMergeTagQuery,
    formatMergeTagValue,
    insertMergeTagAtRange,
    isMergeTagCandidate,
    normalizeMergeTagElement,
    normalizeMergeTagValue,
    parseMergeTagElement,
    removeAdjacentMergeTag,
} from '../../src/utils/mergeTag';
import { caretAt, mount } from '../helpers/editor';

const TAG =
    '<span class="erag-merge-tag" data-erag-merge-tag="true" data-erag-merge-tag-value="{{name}}" contenteditable="false">{{name}}</span>';

function element(html: string): Element {
    const template = document.createElement('template');
    template.innerHTML = html;
    return template.content.firstElementChild!;
}

describe('normalizeMergeTagValue', () => {
    it.each([
        ['name', 'name'],
        ['  name  ', 'name'],
        ['{{ name }}', 'name'],
        ['{name}', 'name'],
        ['{{name', 'name'],
        ['na}me{', 'name'],
        ['{{}}', ''],
    ])('%j → %j', (value, expected) => {
        expect(normalizeMergeTagValue(value)).toBe(expected);
    });
});

describe('formatMergeTagValue', () => {
    it.each([
        ['name', '{{name}}'],
        ['{{ name }}', '{{name}}'],
        ['{name}', '{{name}}'],
    ])('%j → %j', (value, expected) => {
        expect(formatMergeTagValue(value)).toBe(expected);
    });
});

describe('detectMergeTagQuery', () => {
    it.each([
        ['an empty query', '<p>Hi {{|</p>', '', '{{'],
        ['a typed query', '<p>Hi {{first|</p>', 'first', '{{first'],
        ['a query with spaces', '<p>{{ first   na|</p>', 'first na', '{{ first   na'],
        ['after a closed tag', '<p>{{a}} {{b|</p>', 'b', '{{b'],
    ])('detects %s', (_, html, query, text) => {
        const match = detectMergeTagQuery(mount(html));
        expect(match?.query).toBe(query);
        expect(match?.range.toString()).toBe(text);
    });

    it('detects a query split across inline elements', () => {
        const root = mount('<p>Hi {<b>{fir|</b></p>');
        const match = detectMergeTagQuery(root);
        expect(match?.query).toBe('fir');
        expect(match?.range.toString()).toBe('{{fir');
        expect(match?.range.startContainer).toBe(root.firstChild!.firstChild);
    });

    it('does not look into the previous block', () => {
        expect(detectMergeTagQuery(mount('<p>{{</p><p>a|</p>'))).toBeNull();
    });

    it.each([
        ['with no braces', '<p>name|</p>'],
        ['after a closed tag', '<p>{{name}}|</p>'],
        ['with a single brace', '<p>{name|</p>'],
        ['inside a link', '<p><a href="#">{{a|</a></p>'],
        ['inside code', '<p><code>{{a|</code></p>'],
        ['inside a non-editable island', '<p><span contenteditable="false">{{a|</span></p>'],
    ])('ignores text %s', (_, html) => {
        expect(detectMergeTagQuery(mount(html))).toBeNull();
    });

    it('ignores a non-collapsed selection', () => {
        expect(detectMergeTagQuery(mount('<p>[{{a]</p>'))).toBeNull();
    });

    it('ignores a caret that is not in a text node', () => {
        const root = mount('<p>{{a</p>');
        caretAt(root.firstChild!, 1);
        expect(detectMergeTagQuery(root)).toBeNull();
    });

    it('ignores a caret outside the root', () => {
        mount('<p>{{a|</p>');
        expect(detectMergeTagQuery(mount('<p>x</p>'))).toBeNull();
    });
});

describe('createMergeTagElement', () => {
    it('builds a non-editable tag with a normalized value', () => {
        expect(createMergeTagElement({ value: ' name ' }).outerHTML).toBe(TAG);
    });

    it('stores a trimmed name and skips a blank one', () => {
        expect(
            createMergeTagElement({ value: 'a', name: ' First ' }).getAttribute(
                'data-erag-merge-tag-name',
            ),
        ).toBe('First');
        expect(
            createMergeTagElement({ value: 'a', name: '  ' }).hasAttribute(
                'data-erag-merge-tag-name',
            ),
        ).toBe(false);
    });
});

describe('parseMergeTagElement', () => {
    it('reads the value and name back', () => {
        expect(parseMergeTagElement(createMergeTagElement({ value: 'a', name: 'A' }))).toEqual({
            value: '{{a}}',
            name: 'A',
        });
        expect(parseMergeTagElement(element(TAG))).toEqual({ value: '{{name}}' });
    });

    it.each([
        ['a missing value', TAG.replace(' data-erag-merge-tag-value="{{name}}"', '')],
        ['an editable tag', TAG.replace('contenteditable="false"', 'contenteditable="true"')],
        ['a missing class', TAG.replace(' class="erag-merge-tag"', '')],
        ['a missing marker', TAG.replace(' data-erag-merge-tag="true"', '')],
    ])('rejects %s', (_, html) => {
        expect(parseMergeTagElement(element(html))).toBeNull();
    });
});

describe('isMergeTagCandidate', () => {
    it.each([
        ['<span class="erag-merge-tag-x">a</span>', true],
        ['<span data-erag-merge-tag-value="a">a</span>', true],
        ['<span class="other">a</span>', false],
        ['<i class="erag-merge-tag">a</i>', false],
    ])('%s → %s', (html, expected) => {
        expect(isMergeTagCandidate(element(html))).toBe(expected);
    });
});

describe('normalizeMergeTagElement', () => {
    it('rebuilds a valid tag from its value', () => {
        const root = mount(
            `<p>${TAG.replace('>{{name}}<', ' style="color:red">edited<').replace('"{{name}}"', '"name"')}</p>`,
        );
        expect(normalizeMergeTagElement(root.querySelector('span')!)).toBe(true);
        expect(root.innerHTML).toBe(`<p>${TAG}</p>`);
    });

    it('leaves an invalid tag alone', () => {
        const root = mount('<p><span class="erag-merge-tag">x</span></p>');
        expect(normalizeMergeTagElement(root.querySelector('span')!)).toBe(false);
        expect(root.innerHTML).toBe('<p><span class="erag-merge-tag">x</span></p>');
    });
});

describe('insertMergeTagAtRange', () => {
    it('replaces the query with a tag, adds a space and fires input', () => {
        const root = mount('<p>Hi {{na|</p>');
        const match = detectMergeTagQuery(root)!;
        const onInput = vi.fn();
        root.addEventListener('input', onInput);
        expect(insertMergeTagAtRange(root, match.range, { value: 'name' })).toBe(true);
        expect(root.innerHTML).toBe(`<p>Hi ${TAG}&nbsp;</p>`);
        const event = onInput.mock.calls[0]![0] as InputEvent;
        expect(event.inputType).toBe('insertReplacementText');
        expect(event.data).toBe('{{name}}');
        const range = document.getSelection()!.getRangeAt(0);
        expect(range.collapsed).toBe(true);
        expect(range.startContainer).toBe(root.firstChild);
        expect(range.startOffset).toBe(3);
    });

    it('reuses a space that already follows', () => {
        const root = mount('<p>{{na| there</p>');
        const match = detectMergeTagQuery(root)!;
        insertMergeTagAtRange(root, match.range, { value: 'name' });
        expect(root.innerHTML).toBe(`<p>${TAG} there</p>`);
    });

    it('refuses a range outside the root', () => {
        mount('<p>[{{a]</p>');
        const range = document.getSelection()!.getRangeAt(0);
        const root = mount('<p>x</p>');
        expect(insertMergeTagAtRange(root, range, { value: 'a' })).toBe(false);
        expect(root.innerHTML).toBe('<p>x</p>');
    });
});

describe('removeAdjacentMergeTag', () => {
    it('removes the tag before the caret', () => {
        const root = mount(`<p>a${TAG}|b</p>`);
        expect(removeAdjacentMergeTag(root, 'backward')).toEqual({ value: '{{name}}' });
        expect(root.innerHTML).toBe('<p>ab</p>');
    });

    it('removes the tag after the caret', () => {
        const root = mount(`<p>a|${TAG}b</p>`);
        expect(removeAdjacentMergeTag(root, 'forward')).toEqual({ value: '{{name}}' });
        expect(root.innerHTML).toBe('<p>ab</p>');
    });

    it('removes a tag next to an element caret', () => {
        const root = mount(`<p>${TAG}</p>`);
        caretAt(root.firstChild!, 0);
        expect(removeAdjacentMergeTag(root, 'forward')?.value).toBe('{{name}}');
        expect(root.innerHTML).toBe('<p></p>');
    });

    it.each([
        ['the caret is mid-text', `<p>${TAG}a|b</p>`, 'backward'],
        ['the tag is on the other side', `<p>a${TAG}|b</p>`, 'forward'],
        ['the neighbour is not a tag', '<p><b>x</b>|y</p>', 'backward'],
    ] as const)('does nothing when %s', (_, html, direction) => {
        const root = mount(html);
        const before = root.innerHTML;
        expect(removeAdjacentMergeTag(root, direction)).toBeNull();
        expect(root.innerHTML).toBe(before);
    });

    it('does nothing for a non-collapsed selection', () => {
        expect(removeAdjacentMergeTag(mount(`<p>[a]${TAG}</p>`), 'forward')).toBeNull();
    });
});
