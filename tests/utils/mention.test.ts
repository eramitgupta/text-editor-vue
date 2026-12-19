import { describe, expect, it, vi } from 'vitest';
import {
    closestMentionElement,
    createMentionElement,
    detectMentionQuery,
    insertMentionAtRange,
    isMentionCandidate,
    isValidMentionElement,
    normalizeMentionElement,
    parseMentionElement,
    removeAdjacentMention,
} from '../../src/utils/mention';
import { caretAt, mount } from '../helpers/editor';

const MENTION =
    '<span class="erag-mention" data-erag-mention="true" data-erag-mention-id="7" data-erag-mention-label="Ann" contenteditable="false">@Ann</span>';

function element(html: string): Element {
    const template = document.createElement('template');
    template.innerHTML = html;
    return template.content.firstElementChild!;
}

describe('closestMentionElement', () => {
    it('finds the mention around the target', () => {
        const root = mount(`<p>${MENTION}</p>`);
        const mention = root.querySelector('span')!;
        expect(closestMentionElement(mention.firstChild!.parentElement, root)).toBe(mention);
    });

    it('returns null for non-elements, other elements and mentions outside the root', () => {
        const root = mount('<p>x</p>');
        const outside = mount(`<p>${MENTION}</p>`).querySelector('span');
        expect(closestMentionElement(null, root)).toBeNull();
        expect(closestMentionElement(root.firstChild!.firstChild, root)).toBeNull();
        expect(closestMentionElement(root.firstElementChild, root)).toBeNull();
        expect(closestMentionElement(outside, root)).toBeNull();
    });
});

describe('detectMentionQuery', () => {
    it.each([
        ['at the start', '<p>@an|</p>', 'an', '@an'],
        ['after a space', '<p>hi @an.n-a_1|</p>', 'an.n-a_1', '@an.n-a_1'],
        ['after an opening bracket', '<p>(@x|</p>', 'x', '@x'],
        ['with an empty query', '<p>hi @|</p>', '', '@'],
        ['with non-latin letters', '<p>@Zoë|</p>', 'Zoë', '@Zoë'],
    ])('detects a query %s', (_, html, query, text) => {
        const match = detectMentionQuery(mount(html));
        expect(match?.query).toBe(query);
        expect(match?.range.toString()).toBe(text);
    });

    it.each([
        ['inside a word (an email)', '<p>mail@an|</p>'],
        ['after a disallowed character', '<p>@a b|</p>'],
        ['inside a link', '<p><a href="#">@an|</a></p>'],
        ['inside code', '<p><code>@an|</code></p>'],
        ['inside pre', '<pre>@an|</pre>'],
        ['inside a non-editable island', '<p><span contenteditable="false">@an|</span></p>'],
        ['with no @', '<p>an|</p>'],
    ])('ignores a query %s', (_, html) => {
        expect(detectMentionQuery(mount(html))).toBeNull();
    });

    it('ignores a non-collapsed selection', () => {
        expect(detectMentionQuery(mount('<p>[@an]</p>'))).toBeNull();
    });

    it('ignores a caret that is not in a text node', () => {
        const root = mount('<p>@an</p>');
        caretAt(root.firstChild!, 1);
        expect(detectMentionQuery(root)).toBeNull();
    });

    it('ignores a caret outside the root', () => {
        mount('<p>@an|</p>');
        expect(detectMentionQuery(mount('<p>x</p>'))).toBeNull();
    });
});

describe('createMentionElement', () => {
    it('builds a non-editable mention span', () => {
        expect(createMentionElement({ id: 7, label: 'Ann' }).outerHTML).toBe(MENTION);
    });

    it('stores the optional value', () => {
        const mention = createMentionElement({ id: 'u1', label: 'Ann', value: 'ann@x.io' });
        expect(mention.getAttribute('data-erag-mention-value')).toBe('ann@x.io');
    });
});

describe('parseMentionElement / isValidMentionElement', () => {
    it('reads a numeric id back as a number', () => {
        expect(parseMentionElement(element(MENTION))).toEqual({ id: 7, label: 'Ann' });
    });

    it('keeps ids that are not canonical numbers as strings', () => {
        const mention = createMentionElement({ id: '007', label: 'Bond', value: 'v' });
        expect(parseMentionElement(mention)).toEqual({ id: '007', label: 'Bond', value: 'v' });
    });

    it.each([
        ['a missing id', MENTION.replace(' data-erag-mention-id="7"', '')],
        ['a missing label', MENTION.replace(' data-erag-mention-label="Ann"', '')],
        ['an editable span', MENTION.replace('contenteditable="false"', 'contenteditable="true"')],
        ['a missing class', MENTION.replace(' class="erag-mention"', '')],
        ['a missing marker', MENTION.replace(' data-erag-mention="true"', '')],
        ['a different tag', MENTION.replace(/span/g, 'b')],
    ])('rejects %s', (_, html) => {
        expect(isValidMentionElement(element(html))).toBe(false);
        expect(parseMentionElement(element(html))).toBeNull();
    });

    it('accepts a full mention', () => {
        expect(isValidMentionElement(element(MENTION))).toBe(true);
    });
});

describe('isMentionCandidate', () => {
    it.each([
        ['<span class="erag-mention-x">a</span>', true],
        ['<span data-erag-mention-id="1">a</span>', true],
        ['<span class="other">a</span>', false],
        ['<b class="erag-mention">a</b>', false],
    ])('%s → %s', (html, expected) => {
        expect(isMentionCandidate(element(html))).toBe(expected);
    });
});

describe('normalizeMentionElement', () => {
    it('replaces a valid mention with a clean one', () => {
        const root = mount(
            `<p>${MENTION.replace('>@Ann<', ' title="x" style="color:red">changed<')}</p>`,
        );
        expect(normalizeMentionElement(root.querySelector('span')!)).toBe(true);
        expect(root.innerHTML).toBe(`<p>${MENTION}</p>`);
    });

    it('leaves an invalid mention alone', () => {
        const root = mount('<p><span class="erag-mention">x</span></p>');
        expect(normalizeMentionElement(root.querySelector('span')!)).toBe(false);
        expect(root.innerHTML).toBe('<p><span class="erag-mention">x</span></p>');
    });
});

describe('insertMentionAtRange', () => {
    it('replaces the query with a mention, adds a space and fires input', () => {
        const root = mount('<p>hi @an|</p>');
        const match = detectMentionQuery(root)!;
        const onInput = vi.fn();
        root.addEventListener('input', onInput);
        expect(insertMentionAtRange(root, match.range, { id: 7, label: 'Ann' })).toBe(true);
        expect(root.innerHTML).toBe(`<p>hi ${MENTION}&nbsp;</p>`);
        expect(onInput).toHaveBeenCalledTimes(1);
        const event = onInput.mock.calls[0]![0] as InputEvent;
        expect(event.inputType).toBe('insertReplacementText');
        expect(event.data).toBe('@Ann');
        const range = document.getSelection()!.getRangeAt(0);
        expect(range.collapsed).toBe(true);
        expect(range.startContainer).toBe(root.firstChild);
        expect(range.startOffset).toBe(3);
    });

    it('refuses a range that does not start with @', () => {
        const root = mount('<p>[an]</p>');
        const range = document.getSelection()!.getRangeAt(0);
        expect(insertMentionAtRange(root, range, { id: 1, label: 'A' })).toBe(false);
        expect(root.innerHTML).toBe('<p>an</p>');
    });

    it('refuses a range outside the root', () => {
        mount('<p>[@an]</p>');
        const range = document.getSelection()!.getRangeAt(0);
        const root = mount('<p>x</p>');
        expect(insertMentionAtRange(root, range, { id: 1, label: 'A' })).toBe(false);
    });
});

describe('removeAdjacentMention', () => {
    it('removes the mention before the caret', () => {
        const root = mount(`<p>a${MENTION}|b</p>`);
        expect(removeAdjacentMention(root, 'backward')).toEqual({ id: 7, label: 'Ann' });
        expect(root.innerHTML).toBe('<p>ab</p>');
    });

    it('removes the mention after the caret', () => {
        const root = mount(`<p>a|${MENTION}b</p>`);
        expect(removeAdjacentMention(root, 'forward')).toEqual({ id: 7, label: 'Ann' });
        expect(root.innerHTML).toBe('<p>ab</p>');
    });

    it('removes a mention next to an element caret', () => {
        const root = mount(`<p>${MENTION}</p>`);
        caretAt(root.firstChild!, 1);
        expect(removeAdjacentMention(root, 'backward')?.label).toBe('Ann');
        expect(root.innerHTML).toBe('<p></p>');
    });

    it.each([
        ['the caret is mid-text', `<p>${MENTION}a|b</p>`, 'backward'],
        ['the mention is on the other side', `<p>a${MENTION}|b</p>`, 'forward'],
        ['the neighbour is not a mention', '<p><b>x</b>|y</p>', 'backward'],
    ] as const)('does nothing when %s', (_, html, direction) => {
        const root = mount(html);
        const before = root.innerHTML;
        expect(removeAdjacentMention(root, direction)).toBeNull();
        expect(root.innerHTML).toBe(before);
    });

    it('does nothing for a non-collapsed selection', () => {
        const root = mount(`<p>[a]${MENTION}</p>`);
        expect(removeAdjacentMention(root, 'forward')).toBeNull();
    });
});
