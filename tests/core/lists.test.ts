import { describe, expect, it } from 'vitest';
import {
    clearChecklistItem,
    isChecklist,
    isListActive,
    liftListItem,
    listItemOf,
    nestListItem,
    toggleList,
} from '../../src/core/lists';
import { mount, selectedText } from '../helpers/editor';

const CHECKBOX = '<input type="checkbox" data-erag-checklist-checkbox="true">';

function item(root: HTMLElement, text: string): HTMLLIElement {
    const found = [...root.querySelectorAll('li')].find(
        (li) => li.firstChild?.textContent === text,
    );
    if (!found) throw new Error(`no item ${text}`);
    return found;
}

describe('listItemOf', () => {
    it('returns the closest list item around a node', () => {
        const root = mount('<ul><li><p><strong>a</strong></p></li></ul>');
        const strong = root.querySelector('strong') as HTMLElement;
        expect(listItemOf(strong.firstChild as Text, root)).toBe(root.querySelector('li'));
        expect(listItemOf(strong, root)).toBe(root.querySelector('li'));
    });

    it('returns null outside a list', () => {
        const root = mount('<p>a</p>');
        expect(listItemOf(root.querySelector('p') as HTMLElement, root)).toBeNull();
    });

    it('returns null for a list item outside the root', () => {
        const outer = document.createElement('li');
        const root = mount('<p>a</p>');
        outer.append(root);
        document.body.append(outer);
        expect(listItemOf(root.querySelector('p') as HTMLElement, root)).toBeNull();
        outer.remove();
    });
});

describe('isChecklist', () => {
    it('is true for a list marked as a checklist', () => {
        const root = mount('<ul data-erag-checklist="true"><li>a</li></ul><ul><li>b</li></ul>');
        const [checklist, plain] = root.querySelectorAll('ul');
        expect(isChecklist(checklist as Element)).toBe(true);
        expect(isChecklist(plain as Element)).toBe(false);
    });
});

describe('isListActive', () => {
    it('is false without a selection in the editor', () => {
        const root = mount('<ul><li>a</li></ul>');
        expect(isListActive(root, 'ul')).toBe(false);
    });

    it('is true for a caret in a list of the type', () => {
        const root = mount('<ul><li>a|b</li></ul>');
        expect(isListActive(root, 'ul')).toBe(true);
        expect(isListActive(root, 'ol')).toBe(false);
    });

    it('is false for a caret outside a list', () => {
        expect(isListActive(mount('<p>a|b</p>'), 'ul')).toBe(false);
    });

    it('does not count a checklist as a bullet list', () => {
        const root = mount('<ul data-erag-checklist="true"><li>a|b</li></ul>');
        expect(isListActive(root, 'ul')).toBe(false);
    });

    it('is true only when every selected block is in such a list', () => {
        expect(isListActive(mount('<ol><li>[a</li><li>b]</li></ol>'), 'ol')).toBe(true);
        expect(isListActive(mount('<ol><li>[a</li></ol><p>b]</p>'), 'ol')).toBe(false);
    });

    it('uses the innermost list', () => {
        const root = mount('<ul><li>a<ol><li>b|c</li></ol></li></ul>');
        expect(isListActive(root, 'ol')).toBe(true);
        expect(isListActive(root, 'ul')).toBe(false);
    });

    it('does not wrap loose text while checking', () => {
        const root = mount('a|b');
        expect(isListActive(root, 'ul')).toBe(false);
        expect(root.innerHTML).toBe('ab');
    });
});

describe('toggleList', () => {
    it('returns false without a selection in the editor', () => {
        const root = mount('<p>a</p>');
        expect(toggleList(root, 'ul')).toBe(false);
        expect(root.innerHTML).toBe('<p>a</p>');
    });

    it.each(['ul', 'ol'] as const)('turns a paragraph into a %s item', (type) => {
        const root = mount('<p>a|b</p>');
        expect(toggleList(root, type)).toBe(true);
        expect(root.innerHTML).toBe(`<${type}><li>ab</li></${type}>`);
    });

    it('puts neighbouring blocks into one list and keeps the selection', () => {
        const root = mount('<p>[a</p><div>b]</div><p>c</p>');
        toggleList(root, 'ul');
        expect(root.innerHTML).toBe('<ul><li>a</li><li>b</li></ul><p>c</p>');
        expect(selectedText()).toBe('ab');
    });

    it('puts blocks that are not neighbours into separate lists', () => {
        const root = mount('<p>[a</p><hr><p>b]</p>');
        toggleList(root, 'ul');
        expect(root.innerHTML).toBe('<ul><li>a</li></ul><hr><ul><li>b</li></ul>');
    });

    it('wraps a heading inside an item instead of renaming it', () => {
        const root = mount('<h2>a|b</h2>');
        toggleList(root, 'ol');
        expect(root.innerHTML).toBe('<ol><li><h2>ab</h2></li></ol>');
    });

    it('wraps loose text in a paragraph item', () => {
        const root = mount('a|b');
        toggleList(root, 'ul');
        expect(root.innerHTML).toBe('<ul><li>ab</li></ul>');
    });

    it('joins a list of the same kind next to the new one', () => {
        const root = mount('<ul><li>a</li></ul><p>b|</p><ul><li>c</li></ul>');
        toggleList(root, 'ul');
        expect(root.innerHTML).toBe('<ul><li>a</li><li>b</li><li>c</li></ul>');
    });

    it('does not join a list of another kind', () => {
        const root = mount('<ol><li>a</li></ol><p>b|</p>');
        toggleList(root, 'ul');
        expect(root.innerHTML).toBe('<ol><li>a</li></ol><ul><li>b</li></ul>');
    });

    it('puts a list inside each selected table cell', () => {
        const root = mount('<table><tbody><tr><td>[a</td><td>b]</td></tr></tbody></table>');
        toggleList(root, 'ul');
        expect(root.querySelector('tr')?.innerHTML).toBe(
            '<td><ul><li>a</li></ul></td><td><ul><li>b</li></ul></td>',
        );
    });

    it('takes items out of a list of the same type', () => {
        const root = mount('<ul><li>[a</li><li>b]</li></ul>');
        toggleList(root, 'ul');
        expect(root.innerHTML).toBe('<p>a</p><p>b</p>');
        expect(selectedText()).toBe('ab');
    });

    it('splits the list around an item taken out of the middle', () => {
        const root = mount('<ol><li>a</li><li>b|</li><li>c</li></ol>');
        toggleList(root, 'ol');
        expect(root.innerHTML).toBe('<ol><li>a</li></ol><p>b</p><ol><li>c</li></ol>');
    });

    it('takes a nested item all the way out', () => {
        const root = mount('<ul><li>a<ul><li>b|</li></ul></li></ul>');
        toggleList(root, 'ul');
        expect(root.innerHTML).toBe('<ul><li>a</li></ul><p>b</p>');
    });

    it('fills an emptied item with a line break', () => {
        const root = mount('<ul><li><br></li></ul>');
        const li = root.querySelector('li') as HTMLElement;
        const range = document.createRange();
        range.setStart(li, 0);
        document.getSelection()?.removeAllRanges();
        document.getSelection()?.addRange(range);
        toggleList(root, 'ul');
        expect(root.innerHTML).toBe('<p><br></p>');
    });

    it('keeps blocks inside an item and wraps loose inline runs', () => {
        const root = mount('<ul><li>a<p>b|</p>c</li></ul>');
        toggleList(root, 'ul');
        expect(root.innerHTML).toBe('<p>a</p><p>b</p><p>c</p>');
    });

    it('drops the item value when it becomes a paragraph', () => {
        const root = mount('<ol><li value="3">a|</li></ol>');
        toggleList(root, 'ol');
        expect(root.innerHTML).toBe('<p>a</p>');
    });

    it('changes a list of another type', () => {
        const root = mount('<ul><li>a|</li><li>b</li></ul>');
        toggleList(root, 'ol');
        expect(root.innerHTML).toBe('<ol><li>a</li><li>b</li></ol>');
    });

    it('drops the marker style when the type changes', () => {
        const root = mount('<ol style="list-style-type: lower-roman;"><li>a|</li></ol>');
        toggleList(root, 'ul');
        expect(root.innerHTML).toBe('<ul><li>a</li></ul>');
    });

    it('turns a checklist into a plain bullet list', () => {
        const root = mount(
            `<ul data-erag-checklist="true"><li data-erag-checklist-item="true">${CHECKBOX}&nbsp;a|</li></ul>`,
        );
        toggleList(root, 'ul');
        expect(root.innerHTML).toBe('<ul><li>a</li></ul>');
    });

    it('lists unlisted blocks of a mixed selection without touching listed ones', () => {
        const root = mount('<ul><li>[a</li></ul><p>b]</p>');
        toggleList(root, 'ul');
        expect(root.innerHTML).toBe('<ul><li>a</li><li>b</li></ul>');
    });
});

describe('nestListItem', () => {
    it('moves an item into a new list in the item before it', () => {
        const root = mount('<ol><li>a</li><li>b</li></ol>');
        expect(nestListItem(item(root, 'b'))).toBe(true);
        expect(root.innerHTML).toBe('<ol><li>a<ol><li>b</li></ol></li></ol>');
    });

    it('joins a nested list already in the item before it', () => {
        const root = mount('<ul><li>a<ul><li>b</li></ul></li><li>c</li></ul>');
        nestListItem(item(root, 'c'));
        expect(root.innerHTML).toBe('<ul><li>a<ul><li>b</li><li>c</li></ul></li></ul>');
    });

    it('copies list attributes but not the id', () => {
        const root = mount('<ul id="x" class="y"><li>a</li><li>b</li></ul>');
        nestListItem(item(root, 'b'));
        expect(root.innerHTML).toBe(
            '<ul id="x" class="y"><li>a<ul class="y"><li>b</li></ul></li></ul>',
        );
    });

    it('returns false for the first item', () => {
        const root = mount('<ul><li>a</li></ul>');
        expect(nestListItem(item(root, 'a'))).toBe(false);
        expect(root.innerHTML).toBe('<ul><li>a</li></ul>');
    });
});

describe('liftListItem', () => {
    it('turns a top-level item into a paragraph', () => {
        const root = mount('<ul><li>a</li><li>b</li></ul>');
        expect(liftListItem(item(root, 'a'), root)).toBe(true);
        expect(root.innerHTML).toBe('<p>a</p><ul><li>b</li></ul>');
    });

    it('moves a nested item up one level', () => {
        const root = mount('<ul><li>a<ul><li>b</li></ul></li></ul>');
        const nested = item(root, 'b');
        expect(liftListItem(nested, root)).toBe(true);
        expect(root.innerHTML).toBe('<ul><li>a</li><li>b</li></ul>');
    });

    it('takes the following items along as its own nested list', () => {
        const root = mount('<ul><li>a<ul><li>b</li><li>c</li></ul></li></ul>');
        liftListItem(item(root, 'b'), root);
        expect(root.innerHTML).toBe('<ul><li>a</li><li>b<ul><li>c</li></ul></li></ul>');
    });

    it('returns false for an item outside a list', () => {
        const orphan = document.createElement('li');
        const root = mount('');
        expect(liftListItem(orphan, root)).toBe(false);
    });
});

describe('clearChecklistItem', () => {
    it('keeps a plain space after the checkbox', () => {
        const root = mount(`<ul><li>${CHECKBOX} a</li></ul>`);
        const li = root.querySelector('li') as HTMLLIElement;
        clearChecklistItem(li);
        expect(li.outerHTML).toBe('<li> a</li>');
    });

    it('removes the checkbox, its spacer and the item marker', () => {
        const root = mount(`<ul><li data-erag-checklist-item="true">${CHECKBOX}&nbsp;a</li></ul>`);
        const li = root.querySelector('li') as HTMLLIElement;
        clearChecklistItem(li);
        expect(li.outerHTML).toBe('<li>a</li>');
    });

    it('removes a spacer left empty', () => {
        const root = mount(
            `<ul><li data-erag-checklist-item="true">${CHECKBOX}&nbsp;<em>a</em></li></ul>`,
        );
        const li = root.querySelector('li') as HTMLLIElement;
        clearChecklistItem(li);
        expect(li.outerHTML).toBe('<li><em>a</em></li>');
    });

    it('leaves checkboxes of nested items alone', () => {
        const root = mount(
            `<ul><li data-erag-checklist-item="true">a<ul><li>${CHECKBOX} b</li></ul></li></ul>`,
        );
        const li = root.querySelector('li') as HTMLLIElement;
        clearChecklistItem(li);
        expect(li.outerHTML).toBe(`<li>a<ul><li>${CHECKBOX} b</li></ul></li>`);
    });
});
