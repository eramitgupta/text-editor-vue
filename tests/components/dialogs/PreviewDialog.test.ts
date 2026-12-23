import { afterEach, describe, expect, it, vi } from 'vitest';
import PreviewDialog from '../../../src/components/dialogs/PreviewDialog.vue';
import { mountComponent } from '../../helpers/component';

function dialog(): HTMLElement {
    return document.body.querySelector('[role="dialog"]') as HTMLElement;
}

function button(label: string): HTMLButtonElement | undefined {
    return [...dialog().querySelectorAll('button')].find(
        (item) => item.textContent?.trim() === label,
    );
}

afterEach(() => {
    vi.unstubAllGlobals();
});

describe('PreviewDialog', () => {
    it('shows the html with the content style', async () => {
        await mountComponent(PreviewDialog, {
            html: '<p><strong>Hi</strong></p>',
            contentStyle: 'color: red;',
        });
        const preview = dialog().querySelector('.erag-preview') as HTMLElement;
        expect(dialog().getAttribute('aria-label')).toBe('Preview');
        expect(dialog().classList.contains('erag-dialog--wide')).toBe(true);
        expect(preview.innerHTML).toBe('<p><strong>Hi</strong></p>');
        expect(preview.style.color).toBe('red');
    });

    it('prints the previewed content', async () => {
        const print = vi.fn();
        vi.stubGlobal('print', print);
        await mountComponent(PreviewDialog, { html: '<p>Print me</p>', contentStyle: '' });
        button('Print')?.click();
        expect(print).toHaveBeenCalledTimes(1);
        expect(document.body.querySelector('.erag-print-portal')?.textContent).toBe('Print me');
        window.dispatchEvent(new Event('afterprint'));
        expect(document.body.querySelector('.erag-print-portal')).toBeNull();
    });

    it('closes from the Close button and on Escape', async () => {
        const { emitted } = await mountComponent(PreviewDialog, { html: '', contentStyle: '' });
        button('Close')?.click();
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
        expect(emitted.close).toHaveLength(2);
    });
});
