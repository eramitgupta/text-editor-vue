import { describe, expect, it } from 'vitest';
import { nextTick } from 'vue';
import CaseChangeMenu from '../../../src/components/toolbar/CaseChangeMenu.vue';
import { mountComponent } from '../../helpers/component';

function items(element: HTMLElement): HTMLButtonElement[] {
    return [...element.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]')];
}

function active(element: HTMLElement): string[] {
    return items(element)
        .filter((item) => item.classList.contains('erag-is-active'))
        .map((item) => item.dataset.eragCase ?? '');
}

function key(element: HTMLElement, name: string): KeyboardEvent {
    const event = new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true });
    (document.activeElement ?? element).dispatchEvent(event);
    return event;
}

describe('CaseChangeMenu', () => {
    it('lists the case modes with the current one checked', async () => {
        const { element } = await mountComponent(CaseChangeMenu, { mode: 'uppercase' });
        expect(element.querySelector('[role="menu"]')?.getAttribute('aria-label')).toBe(
            'Change text case',
        );
        expect(
            items(element).map((item) => item.querySelector('.erag-case-menu__label')?.textContent),
        ).toEqual(['lowercase', 'UPPERCASE', 'Title Case']);
        expect(items(element).map((item) => item.getAttribute('aria-checked'))).toEqual([
            'false',
            'true',
            'false',
        ]);
    });

    it('focuses the current mode, or the first item without one', async () => {
        const current = await mountComponent(CaseChangeMenu, { mode: 'titlecase' });
        await nextTick();
        expect(document.activeElement).toBe(items(current.element)[2]);
        current.unmount();
        const none = await mountComponent(CaseChangeMenu, { mode: null });
        await nextTick();
        expect(document.activeElement).toBe(items(none.element)[0]);
        expect(
            items(none.element).every((item) => item.getAttribute('aria-checked') === 'false'),
        ).toBe(true);
    });

    it('highlights the hovered item and restores the focused one on leave', async () => {
        const { element } = await mountComponent(CaseChangeMenu, { mode: 'lowercase' });
        await nextTick();
        expect(active(element)).toEqual(['lowercase']);
        items(element)[2]?.dispatchEvent(new Event('pointerenter'));
        await nextTick();
        expect(active(element)).toEqual(['titlecase']);
        element.querySelector('[role="menu"]')?.dispatchEvent(new Event('pointerleave'));
        await nextTick();
        expect(active(element)).toEqual(['lowercase']);
    });

    it('emits the chosen mode', async () => {
        const { element, emitted } = await mountComponent(CaseChangeMenu, { mode: null });
        items(element)[1]?.click();
        expect(emitted.select).toEqual([['uppercase']]);
    });

    it('moves focus with arrow, Home and End keys', async () => {
        const { element } = await mountComponent(CaseChangeMenu, { mode: 'lowercase' });
        await nextTick();
        key(element, 'ArrowDown');
        expect(document.activeElement).toBe(items(element)[1]);
        key(element, 'End');
        expect(document.activeElement).toBe(items(element)[2]);
        key(element, 'ArrowDown');
        expect(document.activeElement).toBe(items(element)[0]);
        key(element, 'ArrowUp');
        key(element, 'Home');
        expect(document.activeElement).toBe(items(element)[0]);
    });

    it('closes on Escape', async () => {
        const { element, emitted } = await mountComponent(CaseChangeMenu, { mode: null });
        await nextTick();
        key(element, 'Escape');
        expect(emitted.close).toHaveLength(1);
    });
});
