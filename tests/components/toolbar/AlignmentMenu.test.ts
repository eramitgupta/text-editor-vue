import { describe, expect, it } from 'vitest';
import { nextTick } from 'vue';
import AlignmentMenu from '../../../src/components/toolbar/AlignmentMenu.vue';
import { mountComponent } from '../../helpers/component';

function items(element: HTMLElement): HTMLButtonElement[] {
    return [...element.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]')];
}

function key(element: HTMLElement, name: string): KeyboardEvent {
    const event = new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true });
    (document.activeElement ?? element).dispatchEvent(event);
    return event;
}

describe('AlignmentMenu', () => {
    it('lists the four alignments with the selected one checked', async () => {
        const { element } = await mountComponent(AlignmentMenu, { selected: 'aligncenter' });
        expect(element.querySelector('[role="menu"]')?.getAttribute('aria-label')).toBe(
            'Text alignment',
        );
        expect(items(element).map((item) => item.textContent?.replace('✓', '').trim())).toEqual([
            'Align left',
            'Align center',
            'Align right',
            'Justify',
        ]);
        expect(items(element).map((item) => item.getAttribute('aria-checked'))).toEqual([
            'false',
            'true',
            'false',
            'false',
        ]);
        expect(items(element)[1]?.classList.contains('erag-is-active')).toBe(true);
        expect(items(element)[1]?.querySelector('.erag-case-menu__check')?.textContent).toBe('✓');
    });

    it('focuses the selected alignment when opened', async () => {
        const { element } = await mountComponent(AlignmentMenu, { selected: 'alignright' });
        await nextTick();
        expect(document.activeElement).toBe(items(element)[2]);
    });

    it('emits the chosen alignment', async () => {
        const { element, emitted } = await mountComponent(AlignmentMenu, { selected: 'alignleft' });
        items(element)[3]?.click();
        expect(emitted.select).toEqual([['alignjustify']]);
    });

    it('moves focus with arrow, Home and End keys, wrapping around', async () => {
        const { element } = await mountComponent(AlignmentMenu, { selected: 'alignleft' });
        await nextTick();
        expect(key(element, 'ArrowUp').defaultPrevented).toBe(true);
        expect(document.activeElement).toBe(items(element)[3]);
        key(element, 'ArrowDown');
        expect(document.activeElement).toBe(items(element)[0]);
        key(element, 'End');
        expect(document.activeElement).toBe(items(element)[3]);
        key(element, 'Home');
        expect(document.activeElement).toBe(items(element)[0]);
    });

    it('closes on Escape', async () => {
        const { element, emitted } = await mountComponent(AlignmentMenu, { selected: 'alignleft' });
        await nextTick();
        expect(key(element, 'Escape').defaultPrevented).toBe(true);
        expect(emitted.close).toHaveLength(1);
    });

    it('keeps the editor selection on mousedown', async () => {
        const { element } = await mountComponent(AlignmentMenu, { selected: 'alignleft' });
        const event = new MouseEvent('mousedown', { cancelable: true });
        items(element)[0]?.dispatchEvent(event);
        expect(event.defaultPrevented).toBe(true);
    });
});
