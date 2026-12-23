import { describe, expect, it } from 'vitest';
import { nextTick } from 'vue';
import TableDialog from '../../../src/components/dialogs/TableDialog.vue';
import { mountComponent } from '../../helpers/component';

function dialog(): HTMLElement {
    return document.body.querySelector('[role="dialog"]') as HTMLElement;
}

function cells(): HTMLButtonElement[] {
    return [...dialog().querySelectorAll<HTMLButtonElement>('.erag-table-grid__cell')];
}

describe('TableDialog', () => {
    it('renders a size by size grid with a 2 by 2 default highlight', async () => {
        await mountComponent(TableDialog, { size: 4 });
        expect(dialog().getAttribute('aria-label')).toBe('Insert table');
        expect(cells()).toHaveLength(16);
        expect(cells().filter((cell) => cell.classList.contains('erag-is-active'))).toHaveLength(4);
        expect(dialog().querySelector('.erag-table-grid__label')?.textContent).toBe('2 × 2');
        expect(cells()[5]?.getAttribute('aria-label')).toBe('2 rows by 2 columns');
    });

    it('highlights up to the hovered cell', async () => {
        await mountComponent(TableDialog, { size: 4 });
        cells()[10]?.dispatchEvent(new MouseEvent('mouseenter'));
        await nextTick();
        expect(dialog().querySelector('.erag-table-grid__label')?.textContent).toBe('3 × 3');
        expect(dialog().querySelector('[role="grid"]')?.getAttribute('aria-label')).toBe(
            '3 by 3 table',
        );
        expect(cells().filter((cell) => cell.classList.contains('erag-is-active'))).toHaveLength(9);
    });

    it('highlights up to the focused cell', async () => {
        await mountComponent(TableDialog, { size: 3 });
        cells()[2]?.dispatchEvent(new FocusEvent('focus'));
        await nextTick();
        expect(dialog().querySelector('.erag-table-grid__label')?.textContent).toBe('1 × 3');
    });

    it('saves the rows and columns of the clicked cell', async () => {
        const { emitted } = await mountComponent(TableDialog, { size: 5 });
        cells()[13]?.click();
        expect(emitted.save).toEqual([[3, 4]]);
    });

    it('closes on Escape', async () => {
        const { emitted } = await mountComponent(TableDialog, { size: 3 });
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
        expect(emitted.close).toHaveLength(1);
    });
});
