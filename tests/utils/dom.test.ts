import { describe, expect, it } from 'vitest';
import {
    closestElement,
    closestPhrasingBlock,
    focusableElements,
    isBlockElement,
    liftNestedBlocks,
} from '../../src/utils/dom';
import { mount, selectedText } from '../helpers/editor';

describe('closestElement', () => {
    it('finds the closest tag around the selection', () => {
        const root = mount('<p><a href="#x"><b>li|nk</b></a></p>');
        expect(closestElement(root, 'a')?.getAttribute('href')).toBe('#x');
    });

    it('uses the given range instead of the selection', () => {
        const root = mount('<p>pl|ain</p><blockquote><span>quote</span></blockquote>');
        const range = document.createRange();
        range.setStart(root.querySelector('span')!.firstChild!, 1);
        expect(closestElement(root, 'blockquote', range)?.textContent).toBe('quote');
    });

    it('returns null when no such ancestor exists', () => {
        const root = mount('<p>te|xt</p>');
        expect(closestElement(root, 'a')).toBeNull();
    });

    it('returns null for an ancestor outside the root', () => {
        const wrapper = document.createElement('a');
        document.body.append(wrapper);
        const root = mount('<p>te|xt</p>');
        wrapper.append(root);
        expect(closestElement(root, 'a')).toBeNull();
        wrapper.remove();
    });
});

describe('focusableElements', () => {
    it('lists enabled controls and tabbable elements in document order', () => {
        const container = mount(
            '<button id="a"></button><button id="b" disabled></button><input id="c">' +
                '<input id="d" disabled><select id="e"></select><textarea id="f"></textarea>' +
                '<div id="g" tabindex="0"></div><div id="h" tabindex="-1"></div><span id="i"></span>',
        );
        expect(focusableElements(container).map((element) => element.id)).toEqual([
            'a',
            'c',
            'e',
            'f',
            'g',
        ]);
    });
});

describe('isBlockElement', () => {
    it.each(['p', 'div', 'ul', 'ol', 'table', 'h1', 'blockquote', 'pre', 'hr', 'section'])(
        'treats <%s> as a block',
        (tag) => {
            expect(isBlockElement(document.createElement(tag))).toBe(true);
        },
    );

    it.each(['span', 'b', 'a', 'li', 'img', 'td'])('does not treat <%s> as a block', (tag) => {
        expect(isBlockElement(document.createElement(tag))).toBe(false);
    });

    it('does not treat text nodes as blocks', () => {
        expect(isBlockElement(document.createTextNode('x'))).toBe(false);
    });
});

describe('closestPhrasingBlock', () => {
    it('finds the paragraph or heading around a node', () => {
        const root = mount('<h2><b>title</b></h2>');
        const text = root.querySelector('b')!.firstChild!;
        expect(closestPhrasingBlock(text, root)?.tagName).toBe('H2');
    });

    it('ignores non-phrasing blocks', () => {
        const root = mount('<div><span>x</span></div>');
        expect(closestPhrasingBlock(root.querySelector('span')!, root)).toBeNull();
    });

    it('never returns the root itself', () => {
        const root = document.createElement('p');
        root.textContent = 'x';
        document.body.append(root);
        expect(closestPhrasingBlock(root.firstChild!, root)).toBeNull();
        root.remove();
    });

    it('returns null for a block outside the root', () => {
        const root = mount('<p>in</p>');
        const outside = document.createElement('p');
        outside.textContent = 'out';
        expect(closestPhrasingBlock(outside.firstChild!, root)).toBeNull();
    });
});

describe('liftNestedBlocks', () => {
    it('splits a paragraph around a nested list', () => {
        const root = mount('<p>before<ul><li>item</li></ul>after</p>');
        const paragraph = document.createElement('p');
        paragraph.append('before');
        const list = document.createElement('ul');
        list.innerHTML = '<li>item</li>';
        paragraph.append(list, 'after');
        root.replaceChildren(paragraph);
        liftNestedBlocks(paragraph);
        expect(root.innerHTML).toBe('<p>before</p><ul><li>item</li></ul><p>after</p>');
    });

    it('keeps attributes on the split parts and drops empty ones', () => {
        const root = mount('');
        const heading = document.createElement('h1');
        heading.className = 'x';
        heading.append(' ');
        const table = document.createElement('table');
        heading.append(table, 'text');
        root.append(heading);
        liftNestedBlocks(heading);
        expect(root.innerHTML).toBe('<table></table><h1 class="x">text</h1>');
    });

    it('keeps an otherwise empty run that holds an image', () => {
        const root = mount('');
        const paragraph = document.createElement('p');
        paragraph.append(document.createElement('img'), document.createElement('hr'));
        root.append(paragraph);
        liftNestedBlocks(paragraph);
        expect(root.innerHTML).toBe('<p><img></p><hr>');
    });

    it('keeps the selection where it was', () => {
        const root = mount('');
        const paragraph = document.createElement('p');
        paragraph.append('before');
        paragraph.append(document.createElement('hr'), 'after');
        root.append(paragraph);
        const range = document.createRange();
        range.setStart(paragraph.lastChild!, 0);
        range.setEnd(paragraph.lastChild!, 3);
        document.getSelection()!.removeAllRanges();
        document.getSelection()!.addRange(range);
        liftNestedBlocks(paragraph);
        expect(selectedText()).toBe('aft');
    });

    it.each([
        ['a paragraph without block children', '<p>plain <b>text</b></p>'],
        ['a non-phrasing block', '<div>a<p>b</p></div>'],
    ])('leaves %s untouched', (_, html) => {
        const root = mount(html);
        liftNestedBlocks(root.firstElementChild);
        expect(root.innerHTML).toBe(html);
    });

    it('accepts null', () => {
        expect(() => liftNestedBlocks(null)).not.toThrow();
    });
});
