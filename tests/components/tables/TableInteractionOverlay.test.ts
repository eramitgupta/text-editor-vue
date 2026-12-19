import { describe, expect, it } from 'vitest';
import TableInteractionOverlay from '../../../src/components/tables/TableInteractionOverlay.vue';
import { mountComponent } from '../../helpers/component';

const tableBox = { top: 10, left: 20, width: 300, height: 120 };
const cellBoxes = [
    { top: 10, left: 20, width: 100, height: 40 },
    { top: 10, left: 120, width: 100, height: 40 },
];

describe('TableInteractionOverlay', () => {
    it('outlines the table box', async () => {
        const { element } = await mountComponent(TableInteractionOverlay, { tableBox, cellBoxes });
        const table = element.querySelector('.erag-table-selection') as HTMLElement;
        expect(table.getAttribute('aria-hidden')).toBe('true');
        expect([table.style.top, table.style.left, table.style.width, table.style.height]).toEqual([
            '10px',
            '20px',
            '300px',
            '120px',
        ]);
    });

    it('outlines each selected cell', async () => {
        const { element, setProps } = await mountComponent(TableInteractionOverlay, {
            tableBox,
            cellBoxes,
        });
        const cells = [...element.querySelectorAll<HTMLElement>('.erag-table-cell-selection')];
        expect(cells.map((cell) => cell.style.left)).toEqual(['20px', '120px']);
        expect(cells[1]?.style.width).toBe('100px');
        await setProps({ cellBoxes: [] });
        expect(element.querySelectorAll('.erag-table-cell-selection')).toHaveLength(0);
    });

    it('offers a resize handle in each corner', async () => {
        const { element } = await mountComponent(TableInteractionOverlay, { tableBox, cellBoxes });
        const handles = [...element.querySelectorAll('.erag-table-selection__handle')];
        expect(handles.map((handle) => handle.getAttribute('aria-label'))).toEqual([
            'Resize table from north west',
            'Resize table from north east',
            'Resize table from south west',
            'Resize table from south east',
        ]);
    });

    it('emits resizeStart with the event and handle', async () => {
        const { element, emitted } = await mountComponent(TableInteractionOverlay, {
            tableBox,
            cellBoxes,
        });
        const handle = element.querySelector(
            '.erag-table-selection__handle--south-east',
        ) as HTMLElement;
        const event = new PointerEvent('pointerdown');
        handle.dispatchEvent(event);
        expect(emitted.resizeStart).toEqual([[event, 'south-east']]);
    });
});
