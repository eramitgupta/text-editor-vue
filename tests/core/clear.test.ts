import { describe, expect, it } from 'vitest';
import { clearFormatting, unlink } from '../../src/core';
import { mount } from './editor';

describe('unlink', () => {
    it('removes the link and keeps its text', () => {
        const root = mount('<p><a href="https://example.test">a[b]c</a></p>');
        unlink(root);
        expect(root.innerHTML).toBe('<p>abc</p>');
    });

    it('returns false when there is no link', () => {
        const root = mount('<p>a|</p>');
        expect(unlink(root)).toBe(false);
    });
});

describe('clearFormatting', () => {
    it('removes marks and styled spans from the selection', () => {
        const root = mount('<p><strong>a[b</strong><span style="color: red;">c]</span></p>');
        clearFormatting(root);
        expect(root.innerHTML).toBe('<p><strong>a</strong>bc</p>');
    });

    it('turns a heading into a paragraph', () => {
        const root = mount('<h2><em>[ab]</em></h2>');
        clearFormatting(root);
        expect(root.innerHTML).toBe('<p>ab</p>');
    });

    it('keeps a list item in its list', () => {
        const root = mount('<ul><li><em>[a]</em></li></ul>');
        clearFormatting(root);
        expect(root.innerHTML).toBe('<ul><li>a</li></ul>');
    });

    it('removes links', () => {
        const root = mount('<p><a href="https://example.test">[a]</a></p>');
        clearFormatting(root);
        expect(root.innerHTML).toBe('<p>a</p>');
    });

    it('keeps mentions whole', () => {
        const root = mount(
            '<p><strong>[a<span contenteditable="false" data-erag-mention="true">@Amit</span>]</strong></p>',
        );
        clearFormatting(root);
        expect(root.innerHTML).toBe(
            '<p>a<span contenteditable="false" data-erag-mention="true">@Amit</span></p>',
        );
    });
});
