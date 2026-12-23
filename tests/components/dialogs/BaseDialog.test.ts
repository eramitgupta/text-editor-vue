import { describe, expect, it } from 'vitest';
import { h, nextTick } from 'vue';
import BaseDialog from '../../../src/components/dialogs/BaseDialog.vue';
import { mountComponent } from '../../helpers/component';

function dialog(): HTMLElement {
    return document.body.querySelector('[role="dialog"]') as HTMLElement;
}

function slots(withFooter = true): Record<string, () => unknown> {
    const result: Record<string, () => unknown> = {
        default: () => [h('input', { class: 'first' }), h('input', { class: 'second' })],
    };
    if (withFooter) result.footer = () => h('button', { class: 'last', type: 'button' }, 'OK');
    return result;
}

describe('BaseDialog', () => {
    it('teleports a labelled modal dialog to the body', async () => {
        const { element } = await mountComponent(BaseDialog, { title: 'Hello' }, slots());
        expect(element.querySelector('[role="dialog"]')).toBeNull();
        expect(dialog().getAttribute('aria-modal')).toBe('true');
        expect(dialog().getAttribute('aria-label')).toBe('Hello');
        expect(dialog().querySelector('.erag-dialog__title')?.textContent).toBe('Hello');
        expect(dialog().querySelector('.erag-dialog__body input.first')).not.toBeNull();
    });

    it('focuses the first focusable element on open', async () => {
        await mountComponent(BaseDialog, { title: 'Focus' }, slots());
        await nextTick();
        expect(document.activeElement).toBe(dialog().querySelector('.erag-dialog__close'));
    });

    it('applies the wide, compact and body classes', async () => {
        await mountComponent(
            BaseDialog,
            { title: 'Look', wide: true, compact: true, bodyClass: 'custom-body' },
            slots(),
        );
        expect(dialog().classList.contains('erag-dialog--wide')).toBe(true);
        expect(dialog().classList.contains('erag-dialog--compact')).toBe(true);
        expect(dialog().querySelector('.erag-dialog__body.custom-body')).not.toBeNull();
    });

    it('renders the footer only when a footer slot is given', async () => {
        const { unmount } = await mountComponent(BaseDialog, { title: 'A' }, slots(false));
        expect(dialog().querySelector('footer')).toBeNull();
        unmount();
        await mountComponent(BaseDialog, { title: 'B', footerDivider: false }, slots());
        const footer = dialog().querySelector('footer') as HTMLElement;
        expect(footer.querySelector('.last')).not.toBeNull();
        expect(footer.classList.contains('erag-dialog__footer--divided')).toBe(false);
    });

    it('divides the footer by default', async () => {
        await mountComponent(BaseDialog, { title: 'A' }, slots());
        expect(dialog().querySelector('footer')?.classList).toContain(
            'erag-dialog__footer--divided',
        );
    });

    it('closes from the close button with a custom label', async () => {
        const { emitted } = await mountComponent(
            BaseDialog,
            { title: 'A', closeLabel: 'Dismiss' },
            slots(),
        );
        const close = dialog().querySelector('.erag-dialog__close') as HTMLButtonElement;
        expect(close.getAttribute('aria-label')).toBe('Dismiss');
        close.click();
        expect(emitted.close).toHaveLength(1);
    });

    it('closes on Escape anywhere in the window', async () => {
        const { emitted } = await mountComponent(BaseDialog, { title: 'A' }, slots());
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
        expect(emitted.close).toBeUndefined();
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
        expect(emitted.close).toHaveLength(1);
    });

    it('stops listening for Escape once unmounted', async () => {
        const { emitted, unmount } = await mountComponent(BaseDialog, { title: 'A' }, slots());
        unmount();
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
        expect(emitted.close).toBeUndefined();
    });

    it('closes on a backdrop mousedown but not inside the panel', async () => {
        const { emitted } = await mountComponent(BaseDialog, { title: 'A' }, slots());
        dialog().dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
        expect(emitted.close).toBeUndefined();
        const backdrop = document.body.querySelector('.erag-dialog-backdrop') as HTMLElement;
        backdrop.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
        expect(emitted.close).toHaveLength(1);
    });

    it('traps Tab focus inside the panel', async () => {
        await mountComponent(BaseDialog, { title: 'A' }, slots());
        const first = dialog().querySelector('.erag-dialog__close') as HTMLElement;
        const last = dialog().querySelector('.last') as HTMLElement;
        last.focus();
        const forward = new KeyboardEvent('keydown', {
            key: 'Tab',
            bubbles: true,
            cancelable: true,
        });
        last.dispatchEvent(forward);
        expect(forward.defaultPrevented).toBe(true);
        expect(document.activeElement).toBe(first);
        const backward = new KeyboardEvent('keydown', {
            key: 'Tab',
            shiftKey: true,
            bubbles: true,
            cancelable: true,
        });
        first.dispatchEvent(backward);
        expect(backward.defaultPrevented).toBe(true);
        expect(document.activeElement).toBe(last);
    });

    it('locks page scrolling while open', async () => {
        const { unmount } = await mountComponent(BaseDialog, { title: 'A' }, slots());
        expect(document.body.style.overflow).toBe('hidden');
        unmount();
        expect(document.body.style.overflow).toBe('');
    });
});
