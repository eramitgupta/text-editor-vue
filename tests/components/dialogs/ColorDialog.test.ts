import { describe, expect, it } from 'vitest';
import ColorDialog from '../../../src/components/dialogs/ColorDialog.vue';
import { mountComponent } from '../../helpers/component';

const colors = ['#000000', '#ff0000'];

function dialog(): HTMLElement {
    return document.body.querySelector('[role="dialog"]') as HTMLElement;
}

describe('ColorDialog', () => {
    it('is titled for text color', async () => {
        await mountComponent(ColorDialog, { mode: 'forecolor', colors });
        expect(dialog().getAttribute('aria-label')).toBe('Text color');
    });

    it('is titled for background color', async () => {
        await mountComponent(ColorDialog, { mode: 'backcolor', colors });
        expect(dialog().getAttribute('aria-label')).toBe('Background color');
    });

    it('lists the colors and emits the chosen one', async () => {
        const { emitted } = await mountComponent(ColorDialog, { mode: 'forecolor', colors });
        const swatches = dialog().querySelectorAll<HTMLButtonElement>(
            '.erag-color-palette__swatch',
        );
        expect(swatches).toHaveLength(2);
        swatches[1]?.click();
        expect(emitted.select).toEqual([['#ff0000']]);
    });

    it('closes on Escape', async () => {
        const { emitted } = await mountComponent(ColorDialog, { mode: 'forecolor', colors });
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
        expect(emitted.close).toHaveLength(1);
    });
});
