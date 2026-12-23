import { describe, expect, it } from 'vitest';
import { nextTick } from 'vue';
import SourceDialog from '../../../src/components/dialogs/SourceDialog.vue';
import { mountComponent } from '../../helpers/component';

function dialog(): HTMLElement {
    return document.body.querySelector('[role="dialog"]') as HTMLElement;
}

function button(label: string): HTMLButtonElement | undefined {
    return [...dialog().querySelectorAll('button')].find(
        (item) => item.textContent?.trim() === label,
    );
}

function textarea(): HTMLTextAreaElement {
    return dialog().querySelector('textarea') as HTMLTextAreaElement;
}

describe('SourceDialog', () => {
    it('shows the html source', async () => {
        await mountComponent(SourceDialog, { html: '<p>Hi</p>', editable: true });
        expect(dialog().getAttribute('aria-label')).toBe('Source code');
        expect(textarea().value).toBe('<p>Hi</p>');
        expect(textarea().readOnly).toBe(false);
    });

    it('applies the edited source', async () => {
        const { emitted } = await mountComponent(SourceDialog, {
            html: '<p>Hi</p>',
            editable: true,
        });
        textarea().value = '<p>Bye</p>';
        textarea().dispatchEvent(new Event('input'));
        await nextTick();
        button('Apply')?.click();
        expect(emitted.save).toEqual([['<p>Bye</p>']]);
    });

    it('inserts four spaces for Tab when editable', async () => {
        await mountComponent(SourceDialog, { html: 'ab', editable: true });
        textarea().setSelectionRange(1, 1);
        const event = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
        textarea().dispatchEvent(event);
        await nextTick();
        expect(event.defaultPrevented).toBe(true);
        expect(textarea().value).toBe('a    b');
    });

    it('is read-only with only a Close button when not editable', async () => {
        const { emitted } = await mountComponent(SourceDialog, {
            html: '<p>Hi</p>',
            editable: false,
        });
        expect(textarea().readOnly).toBe(true);
        expect(button('Apply')).toBeUndefined();
        const event = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
        textarea().dispatchEvent(event);
        expect(event.defaultPrevented).toBe(false);
        button('Close')?.click();
        expect(emitted.close).toHaveLength(1);
    });

    it('cancels without saving, also on Escape', async () => {
        const { emitted } = await mountComponent(SourceDialog, { html: '', editable: true });
        button('Cancel')?.click();
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
        expect(emitted.close).toHaveLength(2);
        expect(emitted.save).toBeUndefined();
    });
});
