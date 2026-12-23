import { describe, expect, it } from 'vitest';
import {
    type Alignment,
    blockTypeAt,
    indent,
    isAlignmentActive,
    outdent,
    setAlignment,
    setBlockStyle,
    setBlockType,
} from '../../src/core/blocks';
import { mount, selectedText } from '../helpers/editor';

describe('setBlockType', () => {
    it('renames the block at the caret', () => {
        const root = mount('<p class="x">a|b</p>');
        expect(setBlockType(root, 'h2')).toBe(true);
        expect(root.innerHTML).toBe('<h2 class="x">ab</h2>');
    });

    it('renames every selected block and keeps the selection', () => {
        const root = mount('<p>a[b</p><h1>c]d</h1>');
        expect(setBlockType(root, 'pre')).toBe(true);
        expect(root.innerHTML).toBe('<pre>ab</pre><pre>cd</pre>');
        expect(selectedText()).toBe('bc');
    });

    it('wraps loose text in the new block', () => {
        const root = mount('a|b');
        expect(setBlockType(root, 'h1')).toBe(true);
        expect(root.innerHTML).toBe('<h1>ab</h1>');
    });

    it.each([
        ['<ul><li>a|b</li></ul>', '<ul><li><h2>ab</h2></li></ul>'],
        [
            '<table><tbody><tr><td>a|b</td></tr></tbody></table>',
            '<table><tbody><tr><td><h2>ab</h2></td></tr></tbody></table>',
        ],
    ])('wraps the contents of a container block: %s', (html, expected) => {
        const root = mount(html);
        expect(setBlockType(root, 'h2')).toBe(true);
        expect(root.innerHTML).toBe(expected);
    });

    it('leaves a container block alone when asked for a paragraph', () => {
        const root = mount('<ul><li>a|b</li></ul>');
        setBlockType(root, 'p');
        expect(root.innerHTML).toBe('<ul><li>ab</li></ul>');
    });

    it('returns false without a selection in the editor', () => {
        const root = mount('<p>ab</p>');
        expect(setBlockType(root, 'h1')).toBe(false);
        expect(root.innerHTML).toBe('<p>ab</p>');
    });
});

describe('blockTypeAt', () => {
    it.each([
        ['<h2>a|b</h2>', 'h2'],
        ['<ul><li>a|b</li></ul>', 'li'],
        ['<blockquote><p>a|b</p></blockquote>', 'p'],
    ])('reads %s as %s', (html, expected) => {
        expect(blockTypeAt(mount(html))).toBe(expected);
    });

    it('returns null for loose text and does not wrap it', () => {
        const root = mount('a|b');
        expect(blockTypeAt(root)).toBeNull();
        expect(root.innerHTML).toBe('ab');
    });

    it('returns null without a selection in the editor', () => {
        expect(blockTypeAt(mount('<p>ab</p>'))).toBeNull();
    });
});

describe('setAlignment', () => {
    it.each<[Alignment, string]>([
        ['center', '<p style="text-align: center;">ab</p>'],
        ['right', '<p style="text-align: right;">ab</p>'],
        ['justify', '<p style="text-align: justify;">ab</p>'],
        ['left', '<p>ab</p>'],
    ])('aligns a paragraph %s', (alignment, expected) => {
        const root = mount('<p>a|b</p>');
        expect(setAlignment(root, alignment)).toBe(true);
        expect(root.innerHTML).toBe(expected);
    });

    it('removes the style when going back to the natural alignment', () => {
        const root = mount('<p style="text-align: center;">a|b</p>');
        setAlignment(root, 'left');
        expect(root.innerHTML).toBe('<p>ab</p>');
    });

    it('replaces the legacy align attribute', () => {
        const root = mount('<p align="right">a|b</p>');
        setAlignment(root, 'center');
        expect(root.innerHTML).toBe('<p style="text-align: center;">ab</p>');
    });

    it('treats right as natural in right-to-left text', () => {
        const root = mount('<p style="direction: rtl; text-align: center;">a|b</p>');
        setAlignment(root, 'right');
        expect(root.innerHTML).toBe('<p style="direction: rtl;">ab</p>');
    });

    it('sets left explicitly in right-to-left text', () => {
        const root = mount('<p style="direction: rtl;">a|b</p>');
        setAlignment(root, 'left');
        expect(root.innerHTML).toBe('<p style="direction: rtl; text-align: left;">ab</p>');
    });

    it('aligns every selected block', () => {
        const root = mount('<p>a[b</p><h1>c]d</h1>');
        setAlignment(root, 'center');
        expect(root.innerHTML).toBe(
            '<p style="text-align: center;">ab</p><h1 style="text-align: center;">cd</h1>',
        );
    });

    it('returns false without a selection in the editor', () => {
        expect(setAlignment(mount('<p>ab</p>'), 'center')).toBe(false);
    });
});

describe('isAlignmentActive', () => {
    it.each<[string, Alignment, boolean]>([
        ['<p>a|b</p>', 'left', true],
        ['<p>a|b</p>', 'center', false],
        ['<p style="text-align: center;">a|b</p>', 'center', true],
        ['<p style="text-align: justify;">a|b</p>', 'justify', true],
        ['<p style="text-align: start;">a|b</p>', 'left', true],
        ['<p style="text-align: end;">a|b</p>', 'right', true],
        ['<p style="direction: rtl;">a|b</p>', 'right', true],
        ['<p style="direction: rtl; text-align: end;">a|b</p>', 'left', true],
        ['<div style="direction: rtl;"><p>a|b</p></div>', 'right', true],
    ])('%s is %s: %s', (html, alignment, expected) => {
        expect(isAlignmentActive(mount(html), alignment)).toBe(expected);
    });

    it('is true only when every selected block has the alignment', () => {
        expect(
            isAlignmentActive(mount('<p style="text-align: right;">a[b</p><p>c]d</p>'), 'right'),
        ).toBe(false);
        expect(
            isAlignmentActive(
                mount('<p style="text-align: right;">a[b</p><p style="text-align: right;">c]d</p>'),
                'right',
            ),
        ).toBe(true);
    });

    it('is false for loose text and without a selection', () => {
        expect(isAlignmentActive(mount('a|b'), 'left')).toBe(false);
        expect(isAlignmentActive(mount('<p>ab</p>'), 'left')).toBe(false);
    });
});

describe('setBlockStyle', () => {
    it('sets a style on the selected blocks', () => {
        const root = mount('<p>a[b</p><p>c]d</p>');
        expect(setBlockStyle(root, 'line-height', '2')).toBe(true);
        expect(root.innerHTML).toBe(
            '<p style="line-height: 2;">ab</p><p style="line-height: 2;">cd</p>',
        );
    });

    it('removes the style and the empty attribute for an empty value', () => {
        const root = mount('<p style="line-height: 2;">a|b</p>');
        setBlockStyle(root, 'line-height', '');
        expect(root.innerHTML).toBe('<p>ab</p>');
    });

    it('keeps other styles when removing one', () => {
        const root = mount('<p style="line-height: 2; color: red;">a|b</p>');
        setBlockStyle(root, 'line-height', '');
        expect(root.innerHTML).toBe('<p style="color: red;">ab</p>');
    });

    it('returns false without a selection in the editor', () => {
        expect(setBlockStyle(mount('<p>ab</p>'), 'line-height', '2')).toBe(false);
    });
});

describe('indent', () => {
    it.each([
        ['<p>a|b</p>', '<p style="margin-left: 40px;">ab</p>'],
        ['<p style="margin-left: 40px;">a|b</p>', '<p style="margin-left: 80px;">ab</p>'],
        ['<div>a|b</div>', '<div style="margin-left: 40px;">ab</div>'],
        [
            '<p style="direction: rtl;">a|b</p>',
            '<p style="direction: rtl; margin-right: 40px;">ab</p>',
        ],
    ])('adds a start margin: %s', (html, expected) => {
        const root = mount(html);
        expect(indent(root)).toBe(true);
        expect(root.innerHTML).toBe(expected);
    });

    it('nests a list item in the item before it', () => {
        const root = mount('<ul><li>a</li><li>b|</li></ul>');
        expect(indent(root)).toBe(true);
        expect(root.innerHTML).toBe('<ul><li>a<ul><li>b</li></ul></li></ul>');
    });

    it('returns false for a first list item, which cannot nest', () => {
        const root = mount('<ul><li>a|</li></ul>');
        expect(indent(root)).toBe(false);
        expect(root.innerHTML).toBe('<ul><li>a</li></ul>');
    });

    it('indents the contents of a table cell in a wrapper', () => {
        const root = mount('<table><tbody><tr><td>a|b</td></tr></tbody></table>');
        expect(indent(root)).toBe(true);
        expect(root.innerHTML).toBe(
            '<table><tbody><tr><td><div style="margin-left: 40px;">ab</div></td></tr></tbody></table>',
        );
    });

    it('indents blocks and list items in one selection', () => {
        const root = mount('<p>a[b</p><ul><li>c</li><li>d]e</li></ul>');
        expect(indent(root)).toBe(true);
        expect(root.innerHTML).toBe(
            '<p style="margin-left: 40px;">ab</p><ul><li>c<ul><li>de</li></ul></li></ul>',
        );
    });

    it('returns false without a selection in the editor', () => {
        expect(indent(mount('<p>ab</p>'))).toBe(false);
    });
});

describe('outdent', () => {
    it.each([
        ['<p style="margin-left: 80px;">a|b</p>', '<p style="margin-left: 40px;">ab</p>'],
        ['<p style="margin-left: 40px;">a|b</p>', '<p>ab</p>'],
        ['<p style="margin-left: 20px;">a|b</p>', '<p>ab</p>'],
        ['<div style="margin-left: 40px;">a|b</div>', '<div>ab</div>'],
        [
            '<p style="direction: rtl; margin-right: 40px;">a|b</p>',
            '<p style="direction: rtl;">ab</p>',
        ],
    ])('reduces the start margin: %s', (html, expected) => {
        const root = mount(html);
        expect(outdent(root)).toBe(true);
        expect(root.innerHTML).toBe(expected);
    });

    it('returns false for a block without margin outside a quote', () => {
        const root = mount('<p>a|b</p>');
        expect(outdent(root)).toBe(false);
        expect(root.innerHTML).toBe('<p>ab</p>');
    });

    it('takes a block out of a quote', () => {
        const root = mount('<blockquote><p>a|b</p></blockquote>');
        expect(outdent(root)).toBe(true);
        expect(root.innerHTML).toBe('<p>ab</p>');
    });

    it('splits the quote around a middle block', () => {
        const root = mount('<blockquote><p>a</p><p>b|</p><p>c</p></blockquote>');
        outdent(root);
        expect(root.innerHTML).toBe(
            '<blockquote><p>a</p></blockquote><p>b</p><blockquote><p>c</p></blockquote>',
        );
    });

    it('removes margin before leaving a quote', () => {
        const root = mount('<blockquote><p style="margin-left: 40px;">a|b</p></blockquote>');
        outdent(root);
        expect(root.innerHTML).toBe('<blockquote><p>ab</p></blockquote>');
    });

    it('lifts a nested list item up a level', () => {
        const root = mount('<ul><li>a<ul><li>b|</li></ul></li></ul>');
        expect(outdent(root)).toBe(true);
        expect(root.innerHTML).toBe('<ul><li>a</li><li>b</li></ul>');
    });

    it('lifts a top-level list item out of the list', () => {
        const root = mount('<ul><li>a</li><li>b|</li></ul>');
        expect(outdent(root)).toBe(true);
        expect(root.innerHTML).toBe('<ul><li>a</li></ul><p>b</p>');
    });

    it('unwraps an indent wrapper in a table cell once its margin is gone', () => {
        const root = mount(
            '<table><tbody><tr><td><div style="margin-left: 40px;">a|b</div></td></tr></tbody></table>',
        );
        expect(outdent(root)).toBe(true);
        expect(root.innerHTML).toBe('<table><tbody><tr><td>ab</td></tr></tbody></table>');
    });

    it('returns false for a table cell', () => {
        const root = mount('<table><tbody><tr><td>a|b</td></tr></tbody></table>');
        expect(outdent(root)).toBe(false);
        expect(root.innerHTML).toBe('<table><tbody><tr><td>ab</td></tr></tbody></table>');
    });

    it('returns false without a selection in the editor', () => {
        expect(outdent(mount('<p style="margin-left: 40px;">ab</p>'))).toBe(false);
    });
});
