import { describe, expect, it } from 'vitest';
import { indent, isListActive, outdent, toggleList } from '../../src/core';
import { mount } from './editor';

describe('toggleList', () => {
    it('turns paragraphs into list items', () => {
        const root = mount('<p>[a</p><p>b]</p>');
        toggleList(root, 'ul');
        expect(root.innerHTML).toBe('<ul><li>a</li><li>b</li></ul>');
        expect(isListActive(root, 'ul')).toBe(true);
    });

    it('turns list items back into paragraphs', () => {
        const root = mount('<ul><li>[a</li><li>b]</li></ul>');
        toggleList(root, 'ul');
        expect(root.innerHTML).toBe('<p>a</p><p>b</p>');
    });

    it('splits the list around an item that leaves it', () => {
        const root = mount('<ul><li>a</li><li>b|</li><li>c</li></ul>');
        toggleList(root, 'ul');
        expect(root.innerHTML).toBe('<ul><li>a</li></ul><p>b</p><ul><li>c</li></ul>');
    });

    it('changes the list type', () => {
        const root = mount('<ul><li>a|</li></ul>');
        toggleList(root, 'ol');
        expect(root.innerHTML).toBe('<ol><li>a</li></ol>');
    });

    it('joins a neighbouring list of the same type', () => {
        const root = mount('<ul><li>a</li></ul><p>b|</p>');
        toggleList(root, 'ul');
        expect(root.innerHTML).toBe('<ul><li>a</li><li>b</li></ul>');
    });

    it('keeps a heading inside the new item', () => {
        const root = mount('<h2>a|</h2>');
        toggleList(root, 'ol');
        expect(root.innerHTML).toBe('<ol><li><h2>a</h2></li></ol>');
    });

    it('does not treat a checklist as a bulleted list', () => {
        const root = mount('<ul data-erag-checklist="true"><li>a|</li></ul>');
        expect(isListActive(root, 'ul')).toBe(false);
    });
});

describe('list indent', () => {
    it('nests an item in the item before it and lifts it back', () => {
        const root = mount('<ul><li>a</li><li>b|</li></ul>');
        indent(root);
        expect(root.innerHTML).toBe('<ul><li>a<ul><li>b</li></ul></li></ul>');
        outdent(root);
        expect(root.innerHTML).toBe('<ul><li>a</li><li>b</li></ul>');
    });

    it('keeps the order of the items after a lifted one', () => {
        const root = mount('<ul><li>a<ul><li>b|</li><li>c</li></ul></li></ul>');
        outdent(root);
        expect(root.innerHTML).toBe('<ul><li>a</li><li>b<ul><li>c</li></ul></li></ul>');
    });

    it('cannot nest the first item', () => {
        const root = mount('<ul><li>a|</li></ul>');
        expect(indent(root)).toBe(false);
    });
});
