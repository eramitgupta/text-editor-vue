import { describe, expect, it } from 'vitest';
import { nextTick } from 'vue';
import ColorPalette from '../../../src/components/toolbar/ColorPalette.vue';
import { mountComponent } from '../../helpers/component';

const colors = ['#000000', '#FF0000', '#00ff00'];

function swatches(element: HTMLElement): HTMLButtonElement[] {
    return [...element.querySelectorAll<HTMLButtonElement>('.erag-color-palette__swatch')];
}

describe('ColorPalette', () => {
    it('renders a labelled swatch per color', async () => {
        const { element } = await mountComponent(ColorPalette, {
            colors,
            current: '',
            label: 'Text color',
        });
        expect(element.querySelector('[role="grid"]')?.getAttribute('aria-label')).toBe(
            'Text color',
        );
        expect(swatches(element).map((item) => item.getAttribute('aria-label'))).toEqual(colors);
        expect(swatches(element)[1]?.style.backgroundColor).not.toBe('');
    });

    it('marks the current color active, ignoring case', async () => {
        const { element } = await mountComponent(ColorPalette, {
            colors,
            current: '#ff0000',
            label: 'Text color',
        });
        const active = swatches(element).filter((item) =>
            item.classList.contains('erag-is-active'),
        );
        expect(active.map((item) => item.getAttribute('aria-label'))).toEqual(['#FF0000']);
    });

    it('emits the clicked color', async () => {
        const { element, emitted } = await mountComponent(ColorPalette, {
            colors,
            current: '',
            label: 'Text color',
        });
        swatches(element)[2]?.click();
        expect(emitted.select).toEqual([['#00ff00']]);
    });

    it('emits an empty color to remove it', async () => {
        const { element, emitted } = await mountComponent(ColorPalette, {
            colors,
            current: '#000000',
            label: 'Text color',
        });
        (element.querySelector('.erag-color-palette__remove') as HTMLButtonElement).click();
        expect(emitted.select).toEqual([['']]);
    });

    it('emits a custom color from the picker', async () => {
        const { element, emitted } = await mountComponent(ColorPalette, {
            colors,
            current: '',
            label: 'Text color',
        });
        const picker = element.querySelector('input[type="color"]') as HTMLInputElement;
        expect(picker.value).toBe('#000000');
        picker.value = '#123456';
        picker.dispatchEvent(new Event('input'));
        await nextTick();
        picker.dispatchEvent(new Event('change'));
        expect(emitted.select).toEqual([['#123456']]);
    });
});
