import { describe, expect, it } from 'vitest';
import { unlink } from '../../src/core/links';
import { mount, selectedText } from '../helpers/editor';

describe('unlink', () => {
    it('removes the link around a caret', () => {
        const root = mount('<p>a<a href="/x">b|c</a>d</p>');
        expect(unlink(root)).toBe(true);
        expect(root.innerHTML).toBe('<p>abcd</p>');
    });

    it('removes every link the selection touches and keeps the selection', () => {
        const root = mount(
            '<p><a href="/1">a[b</a> c <a href="/2">d</a></p><p><a href="/3">e]f</a> <a href="/4">g</a></p>',
        );
        expect(unlink(root)).toBe(true);
        expect(root.innerHTML).toBe('<p>ab c d</p><p>ef <a href="/4">g</a></p>');
        expect(selectedText()).toBe('b c de');
    });

    it('removes a link that lies fully inside the selection', () => {
        const root = mount('<p>[a <a href="/x">b</a> c]</p>');
        expect(unlink(root)).toBe(true);
        expect(root.innerHTML).toBe('<p>a b c</p>');
    });

    it('ignores anchors without an href', () => {
        const root = mount('<p><a name="x">a|b</a></p>');
        expect(unlink(root)).toBe(false);
        expect(root.innerHTML).toBe('<p><a name="x">ab</a></p>');
    });

    it('returns false when no link is touched', () => {
        const root = mount('<p>a|b</p><p><a href="/x">c</a></p>');
        expect(unlink(root)).toBe(false);
        expect(root.innerHTML).toBe('<p>ab</p><p><a href="/x">c</a></p>');
    });

    it('returns false without a selection in the editor', () => {
        const root = mount('<p><a href="/x">a</a></p>');
        expect(unlink(root)).toBe(false);
    });

    it('does not remove a link outside the editor that holds it', () => {
        const outer = document.createElement('a');
        outer.href = '/outer';
        document.body.append(outer);
        const root = mount('<p>a|b</p>');
        outer.append(root);
        expect(unlink(root)).toBe(false);
        expect(outer.isConnected).toBe(true);
        outer.remove();
    });
});
