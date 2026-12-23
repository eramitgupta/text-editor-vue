import { afterEach, describe, expect, it, vi } from 'vitest';
import { computed, defineComponent, h, nextTick, shallowRef } from 'vue';
import { useTableInteractions } from '../../src/composables/useTableInteractions';
import { mountComponent } from '../helpers/component';
import { mount } from '../helpers/editor';

type Table = ReturnType<typeof useTableInteractions>;

const GRID =
    '<table><tbody>' +
    '<tr><td>a1</td><td>b1</td><td>c1</td></tr>' +
    '<tr><td>a2</td><td></td><td>c2</td></tr>' +
    '<tr><td>a3</td><td>b3</td><td>c3</td></tr>' +
    '</tbody></table><p>after</p>';

const MERGED =
    '<table><tbody>' +
    '<tr><td rowspan="2" colspan="2">m</td><td>c1</td></tr>' +
    '<tr><td>c2</td></tr>' +
    '<tr><td>a3</td><td>b3</td><td>c3</td></tr>' +
    '</tbody></table>';

async function setup(html = GRID) {
    const root = mount(html);
    root.getBoundingClientRect = () => new DOMRect(0, 0, 500, 600);
    const container = document.createElement('div');
    container.getBoundingClientRect = () => new DOMRect(10, 20, 600, 800);
    document.body.append(container);
    const table = root.querySelector('table') as HTMLTableElement;
    table.getBoundingClientRect = () =>
        new DOMRect(
            0,
            0,
            Number.parseFloat(table.style.width) || 300,
            Number.parseFloat(table.style.height) || 90,
        );
    root.querySelectorAll('td').forEach((cell) => {
        const row = (cell.parentElement as HTMLTableRowElement).rowIndex;
        cell.getBoundingClientRect = () => new DOMRect(cell.cellIndex * 100, row * 30, 100, 30);
    });
    const locked = shallowRef(false);
    const changed = vi.fn();
    let api: Table | undefined;
    const host = await mountComponent(
        defineComponent({
            setup() {
                api = useTableInteractions(
                    shallowRef(root),
                    shallowRef(container),
                    computed(() => locked.value),
                    changed,
                );
                return () => h('div');
            },
        }),
    );
    return { tables: api as Table, root, table, locked, changed, host };
}

function cell(root: HTMLElement, text: string): HTMLTableCellElement {
    const found = [...root.querySelectorAll('td')].find((item) => item.textContent === text);
    if (!found) throw new Error(`No cell ${text}`);
    return found;
}

function emptyCell(root: HTMLElement): HTMLTableCellElement {
    return root.querySelectorAll('tr')[1]?.children[1] as HTMLTableCellElement;
}

function press(target: Element, init: PointerEventInit = {}): PointerEvent {
    const event = new PointerEvent('pointerdown', {
        bubbles: true,
        cancelable: true,
        button: 0,
        ...init,
    });
    target.dispatchEvent(event);
    return event;
}

function nextFrame(): Promise<void> {
    return new Promise((resolve) => requestAnimationFrame(() => resolve()));
}

function texts(cells: Element[]): string[] {
    return cells.map((item) => item.textContent ?? '');
}

afterEach(() => {
    vi.restoreAllMocks();
});

describe('useTableInteractions', () => {
    it('selects a clicked cell and draws boxes relative to the container', async () => {
        const { tables, root } = await setup();

        press(cell(root, 'b1'));
        await nextFrame();

        expect(tables.hasMultipleCells.value).toBe(false);
        expect(tables.tableBox.value).toEqual({ top: -20, left: -10, width: 300, height: 90 });
        expect(tables.cellBoxes.value).toEqual([{ top: -20, left: 90, width: 100, height: 30 }]);
        expect(document.getSelection()?.anchorNode).toBe(cell(root, 'b1'));
    });

    it('extends the selection to a rectangle with Shift', async () => {
        const { tables, root } = await setup();
        press(cell(root, 'a1'));

        press(cell(root, 'b3'), { shiftKey: true });
        await nextFrame();

        expect(tables.hasMultipleCells.value).toBe(true);
        expect(tables.cellBoxes.value).toHaveLength(6);
    });

    it('extends the selection by dragging across cells', async () => {
        const { tables, root } = await setup();
        vi.spyOn(document, 'elementFromPoint').mockReturnValue(cell(root, 'c2'));
        press(cell(root, 'b1'));

        const move = new PointerEvent('pointermove', { buttons: 1, cancelable: true });
        window.dispatchEvent(move);
        await nextFrame();

        expect(move.defaultPrevented).toBe(true);
        expect(tables.cellBoxes.value).toHaveLength(4);
        window.dispatchEvent(new PointerEvent('pointerup'));
        expect(document.getSelection()?.anchorNode).toBe(cell(root, 'c2'));
    });

    it('ignores pointer moves without a pressed button or outside the table', async () => {
        const { tables, root } = await setup();
        const target = vi.spyOn(document, 'elementFromPoint').mockReturnValue(cell(root, 'c3'));
        press(cell(root, 'a1'));

        window.dispatchEvent(new PointerEvent('pointermove', { buttons: 0 }));
        target.mockReturnValue(root.querySelector('p'));
        window.dispatchEvent(new PointerEvent('pointermove', { buttons: 1 }));
        await nextFrame();

        expect(tables.hasMultipleCells.value).toBe(false);
    });

    it('stops extending the selection after the pointer is released', async () => {
        const { tables, root } = await setup();
        vi.spyOn(document, 'elementFromPoint').mockReturnValue(cell(root, 'c3'));
        press(cell(root, 'a1'));

        window.dispatchEvent(new PointerEvent('pointerup'));
        window.dispatchEvent(new PointerEvent('pointermove', { buttons: 1 }));

        expect(tables.hasMultipleCells.value).toBe(false);
    });

    it('clears the selection when a press lands outside a table', async () => {
        const { tables, root } = await setup();
        press(cell(root, 'a1'));
        await nextFrame();

        press(root.querySelector('p') as Element);

        expect(tables.tableBox.value).toBeNull();
        expect(tables.cellBoxes.value).toEqual([]);
    });

    it('ignores right clicks and presses while locked', async () => {
        const { tables, root, locked } = await setup();
        press(cell(root, 'a1'), { button: 2 });
        await nextFrame();
        expect(tables.tableBox.value).toBeNull();

        locked.value = true;
        press(cell(root, 'a1'));
        await nextFrame();
        expect(tables.tableBox.value).toBeNull();
    });

    it('merges a selected block of cells into the first one', async () => {
        const { tables, root, table, changed } = await setup();
        press(cell(root, 'a1'));
        press(emptyCell(root), { shiftKey: true });

        expect(tables.mergeSelectedCells()).toBe(true);

        const merged = table.rows[0]?.cells[0] as HTMLTableCellElement;
        expect(merged.rowSpan).toBe(2);
        expect(merged.colSpan).toBe(2);
        expect(merged.innerHTML).toBe('a1<br>b1<br>a2');
        expect(texts([...(table.rows[0]?.cells ?? [])])).toEqual(['a1b1a2', 'c1']);
        expect(texts([...(table.rows[1]?.cells ?? [])])).toEqual(['c2']);
        expect(tables.hasMultipleCells.value).toBe(false);
        expect(changed).toHaveBeenCalledTimes(1);
    });

    it('writes no rowspan when the merged cells share one row', async () => {
        const { tables, root, table } = await setup();
        press(cell(root, 'a1'));
        press(cell(root, 'b1'), { shiftKey: true });

        expect(tables.mergeSelectedCells()).toBe(true);

        const merged = table.rows[0]?.cells[0] as HTMLTableCellElement;
        expect(merged.getAttribute('colspan')).toBe('2');
        expect(merged.hasAttribute('rowspan')).toBe(false);
    });

    it('does not merge a single cell', async () => {
        const { tables, root, changed } = await setup();
        expect(tables.mergeSelectedCells()).toBe(false);

        press(cell(root, 'a1'));

        expect(tables.mergeSelectedCells()).toBe(false);
        expect(changed).not.toHaveBeenCalled();
    });

    it('colours the selected cells and clears a matching table colour', async () => {
        const { tables, root, table, changed } = await setup();
        table.style.backgroundColor = 'red';
        press(cell(root, 'a1'));
        press(cell(root, 'b1'), { shiftKey: true });

        expect(tables.applyCellBackground('red')).toBe(true);

        expect(cell(root, 'a1').style.backgroundColor).toBe('red');
        expect(cell(root, 'b1').style.backgroundColor).toBe('red');
        expect(cell(root, 'c1').style.backgroundColor).toBe('');
        expect(table.style.backgroundColor).toBe('');
        expect(changed).toHaveBeenCalledTimes(1);
    });

    it('removes the cell colour for transparent, optionally without reporting', async () => {
        const { tables, root, changed } = await setup();
        press(cell(root, 'a1'));
        tables.applyCellBackground('blue', false);
        expect(changed).not.toHaveBeenCalled();

        tables.applyCellBackground('transparent');

        expect(cell(root, 'a1').style.backgroundColor).toBe('');
        expect(changed).toHaveBeenCalledTimes(1);
    });

    it('does not colour without selected cells', async () => {
        const { tables } = await setup();

        expect(tables.applyCellBackground('red')).toBe(false);
    });

    it('opens a context menu on a cell and selects it', async () => {
        const { tables, root } = await setup();
        const event = new MouseEvent('contextmenu', {
            bubbles: true,
            cancelable: true,
            clientX: 40,
            clientY: 60,
        });

        cell(root, 'c3').dispatchEvent(event);
        await nextFrame();

        expect(event.defaultPrevented).toBe(true);
        expect(tables.contextMenu.value).toEqual({ x: 40, y: 60 });
        expect(tables.cellBoxes.value).toHaveLength(1);
    });

    it('keeps a multi-cell selection when the context menu opens inside it', async () => {
        const { tables, root } = await setup();
        press(cell(root, 'a1'));
        press(cell(root, 'b1'), { shiftKey: true });

        cell(root, 'b1').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true }));

        expect(tables.hasMultipleCells.value).toBe(true);
    });

    it('leaves the browser context menu outside tables and while locked', async () => {
        const { tables, root, locked } = await setup();
        const outside = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
        root.querySelector('p')?.dispatchEvent(outside);
        expect(outside.defaultPrevented).toBe(false);

        locked.value = true;
        cell(root, 'a1').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true }));
        expect(tables.contextMenu.value).toBeNull();
    });

    it('closes the context menu on Escape, an outside press or on request', async () => {
        const { tables, root } = await setup();
        const open = (): void => {
            cell(root, 'a1').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true }));
        };
        const menu = document.createElement('div');
        menu.className = 'erag-table-context-menu';
        menu.innerHTML = '<button>Merge</button>';
        document.body.append(menu);

        open();
        menu.firstElementChild?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
        expect(tables.contextMenu.value).not.toBeNull();
        document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
        expect(tables.contextMenu.value).toBeNull();

        open();
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
        expect(tables.contextMenu.value).toBeNull();

        open();
        tables.closeContextMenu();
        expect(tables.contextMenu.value).toBeNull();
        menu.remove();
    });

    it('resizes the table from a corner within its limits', async () => {
        const { tables, root, table, changed } = await setup();
        press(cell(root, 'a1'));
        tables.resizeStart(
            new PointerEvent('pointerdown', { clientX: 300, clientY: 90 }),
            'south-east',
        );

        window.dispatchEvent(new PointerEvent('pointermove', { clientX: 350.4, clientY: 110 }));
        expect(table.style.width).toBe('350px');
        expect(table.style.height).toBe('110px');

        window.dispatchEvent(new PointerEvent('pointermove', { clientX: 2000, clientY: -500 }));
        expect(table.style.width).toBe('500px');
        expect(table.style.height).toBe('36px');

        window.dispatchEvent(new PointerEvent('pointermove', { clientX: -2000, clientY: 90 }));
        expect(table.style.width).toBe('96px');

        window.dispatchEvent(new PointerEvent('pointerup'));
        window.dispatchEvent(new PointerEvent('pointermove', { clientX: 400, clientY: 90 }));
        expect(table.style.width).toBe('96px');
        expect(changed).toHaveBeenCalledTimes(1);
    });

    it('grows the table when a west handle is dragged left', async () => {
        const { tables, root, table } = await setup();
        press(cell(root, 'a1'));
        tables.resizeStart(
            new PointerEvent('pointerdown', { clientX: 0, clientY: 0 }),
            'north-west',
        );

        window.dispatchEvent(new PointerEvent('pointermove', { clientX: -50, clientY: -10 }));

        expect(table.style.width).toBe('350px');
        expect(table.style.height).toBe('100px');
    });

    it('does not resize without a selected table or while locked', async () => {
        const { tables, root, table, locked } = await setup();
        tables.resizeStart(new PointerEvent('pointerdown'), 'south-east');
        window.dispatchEvent(new PointerEvent('pointermove', { clientX: 50 }));
        expect(table.style.width).toBe('');

        press(cell(root, 'a1'));
        locked.value = true;
        await nextTick();
        tables.resizeStart(new PointerEvent('pointerdown'), 'south-east');
        window.dispatchEvent(new PointerEvent('pointermove', { clientX: 50 }));
        expect(table.style.width).toBe('');
    });

    it('clears everything when the editor becomes locked', async () => {
        const { tables, root, locked } = await setup();
        press(cell(root, 'a1'));
        await nextFrame();

        locked.value = true;
        await nextTick();

        expect(tables.tableBox.value).toBeNull();
        expect(tables.cellBoxes.value).toEqual([]);
    });

    it('leaves out a merged cell beside the selected cells', async () => {
        const { tables, root } = await setup(MERGED);
        press(cell(root, 'c1'));
        press(cell(root, 'c2'), { shiftKey: true });

        tables.applyCellBackground('#ff0000');

        expect(cell(root, 'm').style.backgroundColor).toBe('');
        expect(cell(root, 'c1').style.backgroundColor).not.toBe('');
        expect(cell(root, 'c2').style.backgroundColor).not.toBe('');
        expect(cell(root, 'b3').style.backgroundColor).toBe('');
    });

    it('grows the selection to take in a merged cell it partly covers', async () => {
        const { tables, root } = await setup(MERGED);
        press(cell(root, 'c2'));
        press(cell(root, 'b3'), { shiftKey: true });
        await nextFrame();

        expect(tables.cellBoxes.value).toHaveLength(6);
    });

    it('merges a selection that holds a merged cell by its visual size', async () => {
        const { tables, root } = await setup(MERGED);
        press(cell(root, 'm'));
        press(cell(root, 'c2'), { shiftKey: true });

        expect(tables.mergeSelectedCells()).toBe(true);

        const merged = cell(root, 'mc1c2');
        expect(merged.rowSpan).toBe(2);
        expect(merged.colSpan).toBe(3);
    });

    it('drops the box of a selected cell that a command removed', async () => {
        const { tables, root } = await setup();
        press(cell(root, 'c1'));
        await nextFrame();
        expect(tables.cellBoxes.value).toHaveLength(1);

        cell(root, 'c1').remove();
        tables.refresh();
        await nextFrame();

        expect(tables.cellBoxes.value).toEqual([]);
        expect(tables.tableBox.value).not.toBeNull();
    });

    it('clears the boxes once the table is removed', async () => {
        const { tables, root, table } = await setup();
        press(cell(root, 'a1'));
        await nextFrame();

        table.remove();
        tables.refresh();
        await nextFrame();

        expect(tables.tableBox.value).toBeNull();
    });

    it('puts the caret back in the selected cell', async () => {
        const { tables, root } = await setup();
        press(cell(root, 'c1'));
        document.getSelection()?.removeAllRanges();

        tables.restoreSelection();

        expect(document.getSelection()?.anchorNode).toBe(cell(root, 'c1'));
        expect(document.activeElement).toBe(root);
    });

    it('stops listening to the editor once unmounted', async () => {
        const { tables, root, host } = await setup();
        host.unmount();

        press(cell(root, 'a1'));
        await nextFrame();

        expect(tables.tableBox.value).toBeNull();
    });
});
