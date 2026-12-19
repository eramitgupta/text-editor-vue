import { describe, expect, it } from 'vitest';
import { caretAt, mount } from '../helpers/editor';
import {
    checklistCheckboxTarget,
    handleChecklistKeydown,
    insertChecklist,
    isChecklistActive,
    toggleChecklistCheckbox,
} from '../../src/commands/checklistCommands';

const BOX = '<input type="checkbox" contenteditable="false" data-erag-checklist-checkbox="true">';
const ITEM = (text: string): string => `<li data-erag-checklist-item="true">${BOX}${text}</li>`;
const CHECKLIST = (...items: string[]): string =>
    `<ul data-erag-checklist="true">${items.map(ITEM).join('')}</ul>`;

function enter(options: KeyboardEventInit = {}): KeyboardEvent {
    return new KeyboardEvent('keydown', { key: 'Enter', cancelable: true, ...options });
}

function caretText(): string | null | undefined {
    return document.getSelection()?.anchorNode?.textContent;
}

describe('insertChecklist', () => {
    it('turns a paragraph into a checklist and puts the caret after the checkbox', () => {
        const root = mount('<p>a|b</p>');

        expect(insertChecklist(root)).toBe(true);
        expect(root.innerHTML).toBe(CHECKLIST('&nbsp;ab'));
        expect(caretText()).toBe(' ');
    });

    it('turns every selected paragraph into a checklist item', () => {
        const root = mount('<p>[one</p><p>two]</p>');

        expect(insertChecklist(root)).toBe(true);
        expect(root.innerHTML).toBe(CHECKLIST('&nbsp;one', '&nbsp;two'));
    });

    it.each([
        ['bullet', '<ul><li>x|</li></ul>'],
        ['numbered', '<ol><li>x|</li></ol>'],
    ])('turns a %s list into a checklist', (_, html) => {
        const root = mount(html);

        expect(insertChecklist(root)).toBe(true);
        expect(root.innerHTML).toBe(CHECKLIST('&nbsp;x'));
    });

    it('turns the checklist at the caret back into paragraphs', () => {
        const root = mount(CHECKLIST('&nbsp;a|b'));

        expect(insertChecklist(root)).toBe(true);
        expect(root.innerHTML).toBe('<p>ab</p>');
    });

    it('round-trips a paragraph through a checklist', () => {
        const root = mount('<p>a|b</p>');
        insertChecklist(root);
        caretAt(root.querySelector('li')?.lastChild as Node, 1);

        expect(insertChecklist(root)).toBe(true);
        expect(root.innerHTML).toBe('<p>ab</p>');
    });
});

describe('insertChecklist with the whole editor selected', () => {
    it('turns every paragraph into checklist items when the editor element itself is selected', () => {
        const root = mount('<p>item one</p><p>item two</p>');
        document.getSelection()?.selectAllChildren(root);

        expect(insertChecklist(root)).toBe(true);
        expect(root.innerHTML).toBe(CHECKLIST('&nbsp;item one', '&nbsp;item two'));
    });

    it('turns a whole-editor checklist back into paragraphs', () => {
        const root = mount(CHECKLIST('one', 'two'));
        document.getSelection()?.selectAllChildren(root);

        expect(insertChecklist(root)).toBe(true);
        expect(root.innerHTML).toBe('<p>one</p><p>two</p>');
    });
});

describe('insertChecklist turning off one item', () => {
    it('keeps the other items as checklist items with their ticks', () => {
        const ticked = BOX.replace('>', ' checked="">');
        const root = mount(
            `<ul data-erag-checklist="true"><li data-erag-checklist-item="true">${ticked}one</li>${ITEM('tw|o')}</ul>`,
        );

        expect(insertChecklist(root)).toBe(true);
        expect(root.innerHTML).toBe(
            `<ul data-erag-checklist="true"><li data-erag-checklist-item="true">${ticked}one</li></ul><p>two</p>`,
        );
    });
});

describe('handleChecklistKeydown', () => {
    it('adds an empty item after the current one on Enter', () => {
        const root = mount(CHECKLIST('&nbsp;a|b'));
        const event = enter();

        expect(handleChecklistKeydown(root, event)).toBe(true);
        expect(event.defaultPrevented).toBe(true);
        expect(root.innerHTML).toBe(CHECKLIST('&nbsp;ab', '&nbsp;'));
        expect(document.getSelection()?.anchorNode?.parentElement).toBe(
            root.querySelectorAll('li')[1],
        );
    });

    it('gives the new item a spacer when the current one has none', () => {
        const root = mount(CHECKLIST('ab'));
        caretAt(root.querySelector('li')?.lastChild as Node, 1);

        expect(handleChecklistKeydown(root, enter())).toBe(true);
        expect(root.innerHTML).toBe(CHECKLIST('ab', '&nbsp;'));
    });

    it('leaves the checklist with a paragraph on Enter in an empty last item', () => {
        const root = mount(CHECKLIST('&nbsp;a', '&nbsp;|'));

        expect(handleChecklistKeydown(root, enter())).toBe(true);
        expect(root.innerHTML).toBe(`${CHECKLIST('&nbsp;a')}<p><br></p>`);
        expect(document.getSelection()?.anchorNode).toBe(root.querySelector('p'));
    });

    it('removes the checklist when its only item is empty', () => {
        const root = mount(CHECKLIST('&nbsp;|'));

        expect(handleChecklistKeydown(root, enter())).toBe(true);
        expect(root.innerHTML).toBe('<p><br></p>');
    });

    it.each([
        ['Shift+Enter', CHECKLIST('&nbsp;a|'), enter({ shiftKey: true })],
        ['another key', CHECKLIST('&nbsp;a|'), new KeyboardEvent('keydown', { key: 'a' })],
        ['Enter in a bullet list', '<ul><li>a|</li></ul>', enter()],
        ['Enter in an unprepared item', '<ul data-erag-checklist="true"><li>a|</li></ul>', enter()],
        ['Enter in a paragraph', '<p>a|</p>', enter()],
    ])('ignores %s', (_, html, event) => {
        const root = mount(html);

        expect(handleChecklistKeydown(root, event)).toBe(false);
        expect(event.defaultPrevented).toBe(false);
        expect(root.innerHTML).toBe(html.replace('|', ''));
    });
});

describe('checklistCheckboxTarget', () => {
    it('returns the checklist checkbox the event hit', () => {
        const root = mount(CHECKLIST('&nbsp;a'));
        const checkbox = root.querySelector('input') as HTMLInputElement;
        const event = new MouseEvent('click');
        checkbox.dispatchEvent(event);

        expect(checklistCheckboxTarget(root, event)).toBe(checkbox);
    });

    it('ignores other inputs and other elements', () => {
        const root = mount('<p><input type="checkbox">a</p>');
        const plainClick = new MouseEvent('click');
        root.querySelector('input')?.dispatchEvent(plainClick);
        const paragraphClick = new MouseEvent('click');
        root.querySelector('p')?.dispatchEvent(paragraphClick);

        expect(checklistCheckboxTarget(root, plainClick)).toBeNull();
        expect(checklistCheckboxTarget(root, paragraphClick)).toBeNull();
    });

    it('ignores a checklist checkbox outside the editor', () => {
        const root = mount('<p>a</p>');
        const outside = mount(CHECKLIST('&nbsp;b'));
        const event = new MouseEvent('click');
        outside.querySelector('input')?.dispatchEvent(event);

        expect(checklistCheckboxTarget(root, event)).toBeNull();
    });
});

describe('toggleChecklistCheckbox', () => {
    it('checks and unchecks the box through its saved attribute', () => {
        const root = mount(CHECKLIST('&nbsp;a'));
        const checkbox = root.querySelector('input') as HTMLInputElement;

        toggleChecklistCheckbox(checkbox);
        expect(checkbox.checked).toBe(true);
        expect(checkbox.hasAttribute('checked')).toBe(true);

        toggleChecklistCheckbox(checkbox);
        expect(checkbox.checked).toBe(false);
        expect(checkbox.hasAttribute('checked')).toBe(false);
    });

    it('takes the new state from the attribute, not the live property', () => {
        const root = mount(CHECKLIST('&nbsp;a'));
        const checkbox = root.querySelector('input') as HTMLInputElement;
        checkbox.checked = true;

        toggleChecklistCheckbox(checkbox);

        expect(checkbox.checked).toBe(true);
        expect(checkbox.hasAttribute('checked')).toBe(true);
    });
});

describe('isChecklistActive', () => {
    it.each([
        [CHECKLIST('&nbsp;a|b'), true],
        ['<ul><li>a|b</li></ul>', false],
        ['<p>a|b</p>', false],
    ])('is %s → %s', (html, active) => {
        mount(html);

        expect(isChecklistActive()).toBe(active);
    });

    it('is false without a selection', () => {
        mount(CHECKLIST('&nbsp;a'));

        expect(isChecklistActive()).toBe(false);
    });
});
