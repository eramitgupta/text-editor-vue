import { describe, expect, it } from 'vitest';
import { nextTick } from 'vue';
import LineHeightMenu from '../../../src/components/toolbar/LineHeightMenu.vue';
import { mountComponent } from '../../helpers/component';

const options = [
    { label: '1', value: '1' },
    { label: '1.5', value: '1.5' },
    { label: '2', value: '2' },
];

function items(element: HTMLElement): HTMLButtonElement[] {
    return [...element.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]')];
}

function key(element: HTMLElement, name: string): KeyboardEvent {
    const event = new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true });
    (document.activeElement ?? element).dispatchEvent(event);
    return event;
}

describe('LineHeightMenu', () => {
    it('lists the options with the selected one checked', async () => {
        const { element } = await mountComponent(LineHeightMenu, { options, selected: '1.5' });
        expect(element.querySelector('[role="menu"]')?.getAttribute('aria-label')).toBe(
            'Line height',
        );
        expect(
            items(element).map((item) => item.querySelector('.erag-case-menu__label')?.textContent),
        ).toEqual(['1', '1.5', '2']);
        expect(items(element).map((item) => item.getAttribute('aria-checked'))).toEqual([
            'false',
            'true',
            'false',
        ]);
        expect(items(element)[1]?.classList.contains('erag-is-active')).toBe(true);
    });

    it('focuses the selected option, or the first without one', async () => {
        const selected = await mountComponent(LineHeightMenu, { options, selected: '2' });
        await nextTick();
        expect(document.activeElement).toBe(items(selected.element)[2]);
        selected.unmount();
        const none = await mountComponent(LineHeightMenu, { options, selected: null });
        await nextTick();
        expect(document.activeElement).toBe(items(none.element)[0]);
    });

    it('emits the chosen value', async () => {
        const { element, emitted } = await mountComponent(LineHeightMenu, {
            options,
            selected: null,
        });
        items(element)[2]?.click();
        expect(emitted.select).toEqual([['2']]);
    });

    it('moves focus with arrow, Home and End keys', async () => {
        const { element } = await mountComponent(LineHeightMenu, { options, selected: '1' });
        await nextTick();
        key(element, 'ArrowUp');
        expect(document.activeElement).toBe(items(element)[2]);
        key(element, 'Home');
        expect(document.activeElement).toBe(items(element)[0]);
        key(element, 'End');
        expect(document.activeElement).toBe(items(element)[2]);
    });

    it('closes on Escape', async () => {
        const { element, emitted } = await mountComponent(LineHeightMenu, {
            options,
            selected: null,
        });
        await nextTick();
        key(element, 'Escape');
        expect(emitted.close).toHaveLength(1);
    });
});
