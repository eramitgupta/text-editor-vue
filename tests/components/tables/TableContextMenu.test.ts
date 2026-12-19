import { describe, expect, it } from 'vitest';
import { nextTick } from 'vue';
import TableContextMenu from '../../../src/components/tables/TableContextMenu.vue';
import { mountComponent } from '../../helpers/component';

function menu(): HTMLElement {
    return document.body.querySelector('.erag-table-context-menu') as HTMLElement;
}

function items(): HTMLButtonElement[] {
    return [...menu().querySelectorAll<HTMLButtonElement>('[role="menuitem"]')];
}

function item(label: string): HTMLButtonElement {
    return items().find((button) => button.textContent?.trim() === label) as HTMLButtonElement;
}

describe('TableContextMenu', () => {
    it('teleports a labelled menu with every table action', async () => {
        const { element } = await mountComponent(TableContextMenu, {
            position: { x: 40, y: 50 },
            multipleCells: false,
        });
        expect(element.querySelector('.erag-table-context-menu')).toBeNull();
        expect(menu().getAttribute('role')).toBe('menu');
        expect(menu().getAttribute('aria-label')).toBe('Table options');
        expect(items().map((button) => button.textContent?.trim())).toEqual([
            'Cell properties',
            'Table properties',
            'Insert row before',
            'Insert row after',
            'Delete row',
            'Insert column before',
            'Insert column after',
            'Delete column',
            'Split cell',
            'Delete table',
        ]);
    });

    it('opens at the pointer position and takes focus', async () => {
        await mountComponent(TableContextMenu, {
            position: { x: 40, y: 50 },
            multipleCells: false,
        });
        await nextTick();
        expect(menu().style.left).toBe('40px');
        expect(menu().style.top).toBe('50px');
        expect(document.activeElement).toBe(menu());
    });

    it('keeps the menu inside the viewport', async () => {
        await mountComponent(TableContextMenu, {
            position: { x: -100, y: window.innerHeight + 500 },
            multipleCells: false,
        });
        expect(menu().style.left).toBe('8px');
        expect(menu().style.top).toBe(`${Math.max(8, window.innerHeight - 360)}px`);
    });

    it.each([
        ['Cell properties', 'cell-properties'],
        ['Table properties', 'table-properties'],
        ['Insert row before', 'rowBefore'],
        ['Insert row after', 'rowAfter'],
        ['Delete row', 'deleteRow'],
        ['Insert column before', 'columnBefore'],
        ['Insert column after', 'columnAfter'],
        ['Delete column', 'deleteColumn'],
        ['Split cell', 'splitCell'],
        ['Delete table', 'deleteTable'],
    ])('emits %s as %s', async (label, action) => {
        const { emitted } = await mountComponent(TableContextMenu, {
            position: { x: 0, y: 0 },
            multipleCells: false,
        });
        item(label).click();
        expect(emitted.select).toEqual([[action]]);
    });

    it('offers merging when several cells are selected', async () => {
        const { emitted } = await mountComponent(TableContextMenu, {
            position: { x: 0, y: 0 },
            multipleCells: true,
        });
        expect(item('Split cell')).toBeUndefined();
        item('Merge selected cells').click();
        expect(emitted.select).toEqual([['mergeCells']]);
    });

    it('suppresses the native context menu on itself', async () => {
        await mountComponent(TableContextMenu, { position: { x: 0, y: 0 }, multipleCells: false });
        const event = new MouseEvent('contextmenu', { cancelable: true });
        menu().dispatchEvent(event);
        expect(event.defaultPrevented).toBe(true);
    });
});
