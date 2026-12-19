import { describe, expect, it } from 'vitest';
import { nextTick } from 'vue';
import CellPropertiesDialog from '../../../src/components/dialogs/CellPropertiesDialog.vue';
import { mountComponent } from '../../helpers/component';

const initial = {
    target: 'cell',
    cellType: 'th',
    scope: 'col',
    horizontalAlign: 'center',
    verticalAlign: 'top',
} as const;

function dialog(): HTMLElement {
    return document.body.querySelector('[role="dialog"]') as HTMLElement;
}

function selects(): HTMLSelectElement[] {
    return [...dialog().querySelectorAll('select')];
}

function button(label: string): HTMLButtonElement | undefined {
    return [...dialog().querySelectorAll('button')].find(
        (item) => item.textContent?.trim() === label,
    );
}

async function choose(select: HTMLSelectElement | undefined, value: string): Promise<void> {
    if (!select) throw new Error('missing select');
    select.value = value;
    select.dispatchEvent(new Event('change'));
    await nextTick();
}

describe('CellPropertiesDialog', () => {
    it('opens with the initial values', async () => {
        await mountComponent(CellPropertiesDialog, { initial });
        expect(dialog().getAttribute('aria-label')).toBe('Cell properties');
        expect(selects().map((select) => select.value)).toEqual([
            'cell',
            'th',
            'col',
            'center',
            'top',
        ]);
        expect(selects()[2]?.disabled).toBe(false);
    });

    it('applies the edited values', async () => {
        const { emitted } = await mountComponent(CellPropertiesDialog, { initial });
        await choose(selects()[0], 'first-row');
        await choose(selects()[2], 'row');
        await choose(selects()[3], 'right');
        await choose(selects()[4], 'bottom');
        button('Apply')?.click();
        expect(emitted.save).toEqual([
            [
                {
                    target: 'first-row',
                    cellType: 'th',
                    scope: 'row',
                    horizontalAlign: 'right',
                    verticalAlign: 'bottom',
                },
            ],
        ]);
    });

    it('clears and disables the scope for a normal cell', async () => {
        const { emitted } = await mountComponent(CellPropertiesDialog, { initial });
        await choose(selects()[1], 'td');
        expect(selects()[2]?.disabled).toBe(true);
        button('Apply')?.click();
        expect(emitted.save?.[0]?.[0]).toMatchObject({ cellType: 'td', scope: '' });
    });

    it('cancels without saving, also on Escape', async () => {
        const { emitted } = await mountComponent(CellPropertiesDialog, { initial });
        button('Cancel')?.click();
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
        expect(emitted.close).toHaveLength(2);
        expect(emitted.save).toBeUndefined();
    });
});
