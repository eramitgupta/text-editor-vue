import { describe, expect, it } from 'vitest';
import { nextTick } from 'vue';
import TablePropertiesDialog from '../../../src/components/dialogs/TablePropertiesDialog.vue';
import { mountComponent } from '../../helpers/component';

const initial = {
    width: '100%',
    cellPadding: '4px',
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: '#cccccc',
    backgroundColor: '#ffffff',
    alignment: 'left',
};

function dialog(): HTMLElement {
    return document.body.querySelector('[role="dialog"]') as HTMLElement;
}

function button(label: string): HTMLButtonElement | undefined {
    return [...dialog().querySelectorAll('button')].find(
        (item) => item.textContent?.trim() === label,
    );
}

async function change(
    element: HTMLInputElement | HTMLSelectElement | null,
    value: string,
): Promise<void> {
    if (!element) throw new Error('missing field');
    element.value = value;
    element.dispatchEvent(new Event(element instanceof HTMLSelectElement ? 'change' : 'input'));
    await nextTick();
}

describe('TablePropertiesDialog', () => {
    it('opens with the initial values', async () => {
        await mountComponent(TablePropertiesDialog, { initial });
        expect(dialog().getAttribute('aria-label')).toBe('Table properties');
        const text = [...dialog().querySelectorAll<HTMLInputElement>('input[type="text"]')];
        expect(text.map((input) => input.value)).toEqual(['100%', '4px', '1px']);
        const values = [...dialog().querySelectorAll('.erag-color-input__value')];
        expect(values.map((value) => value.textContent)).toEqual(['#cccccc', '#ffffff']);
        const selects = [...dialog().querySelectorAll('select')];
        expect(selects.map((select) => select.value)).toEqual(['solid', 'left']);
    });

    it('applies the edited values', async () => {
        const { emitted } = await mountComponent(TablePropertiesDialog, { initial });
        const text = dialog().querySelectorAll<HTMLInputElement>('input[type="text"]');
        await change(text[0] ?? null, '50%');
        await change(dialog().querySelector('input[aria-label="Border color"]'), '#ff0000');
        const selects = dialog().querySelectorAll('select');
        await change(selects[0] ?? null, 'dashed');
        await change(selects[1] ?? null, 'center');
        expect(dialog().querySelector('.erag-color-input__value')?.textContent).toBe('#ff0000');
        button('Apply')?.click();
        expect(emitted.save).toEqual([
            [
                {
                    ...initial,
                    width: '50%',
                    borderColor: '#ff0000',
                    borderStyle: 'dashed',
                    alignment: 'center',
                },
            ],
        ]);
    });

    it('cancels without saving, also on Escape', async () => {
        const { emitted } = await mountComponent(TablePropertiesDialog, { initial });
        button('Cancel')?.click();
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
        expect(emitted.close).toHaveLength(2);
        expect(emitted.save).toBeUndefined();
    });
});
