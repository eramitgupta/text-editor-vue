import { describe, expect, it } from 'vitest';
import {
    indent,
    isAlignmentActive,
    outdent,
    setAlignment,
    setBlockStyle,
    setBlockType,
} from '../../src/core';
import { mount } from './editor';

describe('setBlockType', () => {
    it('renames the block and keeps the caret', () => {
        const root = mount('<p>a|b</p>');
        setBlockType(root, 'h2');
        expect(root.innerHTML).toBe('<h2>ab</h2>');
        const range = document.getSelection()?.getRangeAt(0);
        expect(range?.startContainer.textContent).toBe('ab');
        expect(range?.startOffset).toBe(1);
    });

    it('changes every selected block', () => {
        const root = mount('<p>[a</p><h3>b]</h3>');
        setBlockType(root, 'pre');
        expect(root.innerHTML).toBe('<pre>a</pre><pre>b</pre>');
    });

    it('leaves a list item in its list', () => {
        const root = mount('<ul><li>a|</li></ul>');
        setBlockType(root, 'p');
        expect(root.innerHTML).toBe('<ul><li>a</li></ul>');
    });

    it('wraps text left loose in the root in a block', () => {
        const root = mount('a|b');
        setBlockType(root, 'h1');
        expect(root.innerHTML).toBe('<h1>ab</h1>');
    });
});

describe('setAlignment', () => {
    it('centres the block', () => {
        const root = mount('<p>a|</p>');
        setAlignment(root, 'center');
        expect(root.innerHTML).toBe('<p style="text-align: center;">a</p>');
        expect(isAlignmentActive(root, 'center')).toBe(true);
    });

    it('drops the style for the natural alignment', () => {
        const root = mount('<p style="text-align: right;">a|</p>');
        setAlignment(root, 'left');
        expect(root.innerHTML).toBe('<p>a</p>');
        expect(isAlignmentActive(root, 'left')).toBe(true);
    });

    it('replaces the old align attribute', () => {
        const root = mount('<p align="center">a|</p>');
        setAlignment(root, 'justify');
        expect(root.innerHTML).toBe('<p style="text-align: justify;">a</p>');
    });
});

describe('setBlockStyle', () => {
    it('sets line height on the whole paragraph', () => {
        const root = mount('<p>a<strong>[b]</strong></p>');
        setBlockStyle(root, 'line-height', '2');
        expect(root.innerHTML).toBe('<p style="line-height: 2;">a<strong>b</strong></p>');
    });
});

describe('indent and outdent', () => {
    it('adds and removes a start margin', () => {
        const root = mount('<p>a|</p>');
        indent(root);
        expect(root.innerHTML).toBe('<p style="margin-left: 40px;">a</p>');
        indent(root);
        expect(root.innerHTML).toBe('<p style="margin-left: 80px;">a</p>');
        outdent(root);
        outdent(root);
        expect(root.innerHTML).toBe('<p>a</p>');
    });

    it('takes a block out of an older indent quote', () => {
        const root = mount(
            '<blockquote style="margin: 0 0 0 40px; border: none; padding: 0px;"><p>a|</p></blockquote>',
        );
        outdent(root);
        expect(root.innerHTML).toBe('<p>a</p>');
    });

    it('does nothing to a block that is not indented', () => {
        const root = mount('<p>a|</p>');
        expect(outdent(root)).toBe(false);
        expect(root.innerHTML).toBe('<p>a</p>');
    });
});
