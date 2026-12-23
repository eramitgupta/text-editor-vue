import { describe, expect, it } from 'vitest';
import { mount } from '../helpers/editor';
import { setListStyle } from '../../src/commands/listCommands';

describe('setListStyle', () => {
    it.each([
        ['ol', 'lower-roman'],
        ['ul', 'square'],
    ] as const)('makes a %s list with the %s style when there is none', (type, style) => {
        const root = mount('<p>a|b</p>');

        expect(setListStyle(root, type, style)).toBe(true);
        expect(root.innerHTML).toBe(
            `<${type} style="list-style-type: ${style};"><li>ab</li></${type}>`,
        );
    });

    it('restyles the list at the caret without unlisting it', () => {
        const root = mount('<ol style="list-style-type: lower-roman;"><li>a|b</li><li>c</li></ol>');

        expect(setListStyle(root, 'ol', 'upper-alpha')).toBe(true);
        expect(root.innerHTML).toBe(
            '<ol style="list-style-type: upper-alpha;"><li>ab</li><li>c</li></ol>',
        );
    });

    it('changes a list of the other type and styles it', () => {
        const root = mount('<ul><li>a|b</li></ul>');

        expect(setListStyle(root, 'ol', 'decimal')).toBe(true);
        expect(root.innerHTML).toBe('<ol style="list-style-type: decimal;"><li>ab</li></ol>');
    });

    it('turns a checklist into a styled bullet list instead of styling the checklist', () => {
        const root = mount(
            '<ul data-erag-checklist="true"><li data-erag-checklist-item="true"><input type="checkbox" contenteditable="false" data-erag-checklist-checkbox="true">&nbsp;a|b</li></ul>',
        );

        expect(setListStyle(root, 'ul', 'circle')).toBe(true);
        expect(root.innerHTML).toBe('<ul style="list-style-type: circle;"><li>ab</li></ul>');
    });

    it('returns false without a selection in the editor', () => {
        const root = mount('<p>ab</p>');

        expect(setListStyle(root, 'ol', 'decimal')).toBe(false);
        expect(root.innerHTML).toBe('<p>ab</p>');
    });
});
