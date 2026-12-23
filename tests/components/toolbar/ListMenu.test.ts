import { describe, expect, it } from 'vitest';
import { nextTick } from 'vue';
import ListMenu from '../../../src/components/toolbar/ListMenu.vue';
import { mountComponent } from '../../helpers/component';

function items(element: HTMLElement): HTMLButtonElement[] {
    return [...element.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]')];
}

function checked(element: HTMLElement): string[] {
    return items(element)
        .filter((item) => item.getAttribute('aria-checked') === 'true')
        .map((item) => item.getAttribute('aria-label') ?? '');
}

function key(element: HTMLElement, name: string): KeyboardEvent {
    const event = new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true });
    (document.activeElement ?? element).dispatchEvent(event);
    return event;
}

describe('ListMenu remove option', () => {
    it('offers Remove list only when the list is active', async () => {
        const inactive = await mountComponent(ListMenu, {
            command: 'bullist',
            active: false,
            selectedStyle: '',
        });
        expect(inactive.element.querySelector('.erag-list-style-menu__remove')).toBeNull();
        inactive.unmount();

        const { element, emitted } = await mountComponent(ListMenu, {
            command: 'numlist',
            active: true,
            selectedStyle: 'decimal',
        });
        const remove = element.querySelector('.erag-list-style-menu__remove') as HTMLElement;
        expect(remove.textContent?.trim()).toBe('Remove list');
        remove.click();
        expect(emitted.remove).toEqual([['numlist']]);
    });
});

describe('ListMenu', () => {
    it('lists bullet styles for bulleted lists', async () => {
        const { element } = await mountComponent(ListMenu, {
            command: 'bullist',
            active: false,
            selectedStyle: '',
        });
        const menu = element.querySelector('[role="menu"]') as HTMLElement;
        expect(menu.getAttribute('aria-label')).toBe('Bulleted list styles');
        expect(menu.classList.contains('erag-list-style-menu--bullist')).toBe(true);
        expect(items(element).map((item) => item.getAttribute('aria-label'))).toEqual([
            'Default bullets',
            'Circle bullets',
            'Disc bullets',
            'Square bullets',
        ]);
        expect(items(element)[1]?.querySelectorAll('.erag-list-style-menu__marker')).toHaveLength(
            3,
        );
    });

    it('lists number styles for numbered lists', async () => {
        const { element } = await mountComponent(ListMenu, {
            command: 'numlist',
            active: false,
            selectedStyle: '',
        });
        expect(element.querySelector('[role="menu"]')?.getAttribute('aria-label')).toBe(
            'Numbered list styles',
        );
        expect(items(element)).toHaveLength(6);
        expect(items(element)[3]?.textContent?.replace(/\s/g, '')).toBe('i.ii.iii.');
    });

    it('checks the selected style only while the list is active', async () => {
        const { element, setProps } = await mountComponent(ListMenu, {
            command: 'numlist',
            active: false,
            selectedStyle: 'lower-roman',
        });
        expect(checked(element)).toEqual([]);
        await setProps({ active: true });
        expect(checked(element)).toEqual(['Lower roman']);
        expect(items(element)[3]?.classList.contains('erag-is-active')).toBe(true);
    });

    it('emits the command and chosen style', async () => {
        const { element, emitted } = await mountComponent(ListMenu, {
            command: 'bullist',
            active: false,
            selectedStyle: '',
        });
        items(element)[3]?.click();
        items(element)[0]?.click();
        expect(emitted.select).toEqual([
            ['bullist', 'square'],
            ['bullist', ''],
        ]);
    });

    it('focuses the first style when opened', async () => {
        const { element } = await mountComponent(ListMenu, {
            command: 'numlist',
            active: true,
            selectedStyle: 'upper-roman',
        });
        await nextTick();
        expect(document.activeElement).toBe(items(element)[0]);
    });

    it('moves focus across the grid with arrow, Home and End keys', async () => {
        const { element } = await mountComponent(ListMenu, {
            command: 'numlist',
            active: false,
            selectedStyle: '',
        });
        await nextTick();
        key(element, 'ArrowRight');
        expect(document.activeElement).toBe(items(element)[1]);
        key(element, 'ArrowDown');
        expect(document.activeElement).toBe(items(element)[4]);
        key(element, 'ArrowLeft');
        expect(document.activeElement).toBe(items(element)[3]);
        key(element, 'ArrowUp');
        expect(document.activeElement).toBe(items(element)[0]);
        key(element, 'End');
        expect(document.activeElement).toBe(items(element)[5]);
        key(element, 'Home');
        expect(document.activeElement).toBe(items(element)[0]);
    });

    it('closes on Escape', async () => {
        const { element, emitted } = await mountComponent(ListMenu, {
            command: 'bullist',
            active: false,
            selectedStyle: '',
        });
        await nextTick();
        expect(key(element, 'Escape').defaultPrevented).toBe(true);
        expect(emitted.close).toHaveLength(1);
    });
});
