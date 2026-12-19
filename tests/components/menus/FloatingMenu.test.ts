import { describe, expect, it } from 'vitest';
import { nextTick } from 'vue';
import FloatingMenu from '../../../src/components/menus/FloatingMenu.vue';
import type { MenuItemDefinition } from '../../../src/types';
import { mountComponent } from '../../helpers/component';

const items: MenuItemDefinition[] = [
    { id: 'bold', label: 'Bold', command: 'bold', shortcut: 'Ctrl+B' },
    { id: 'sep', label: '', separator: true },
    { id: 'preview', label: 'Preview', dialog: 'preview' },
    { id: 'row', label: 'Row', tableOnly: true, command: 'rowBefore' },
    {
        id: 'align',
        label: 'Align',
        children: [
            { id: 'left', label: 'Left', command: 'alignleft' },
            { id: 'right', label: 'Right', command: 'alignright' },
        ],
    },
];

function base(props: Record<string, unknown> = {}): Record<string, unknown> {
    return {
        items,
        disabled: false,
        locked: false,
        activeCommands: {},
        availableCommands: {},
        insideTable: false,
        ...props,
    };
}

function menu(element: HTMLElement): HTMLElement {
    return element.querySelector('.erag-menu') as HTMLElement;
}

function topItems(element: HTMLElement): HTMLButtonElement[] {
    return [
        ...menu(element).querySelectorAll<HTMLButtonElement>(
            ':scope > .erag-menu__entry > .erag-menu__item',
        ),
    ];
}

function item(element: HTMLElement, label: string): HTMLButtonElement {
    return [...element.querySelectorAll<HTMLButtonElement>('.erag-menu__item')].find(
        (button) => button.querySelector('.erag-menu__label')?.textContent === label,
    ) as HTMLButtonElement;
}

function key(target: HTMLElement, name: string): KeyboardEvent {
    const event = new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true });
    target.dispatchEvent(event);
    return event;
}

describe('FloatingMenu', () => {
    it('renders items, separators, shortcuts and submenu arrows', async () => {
        const { element } = await mountComponent(FloatingMenu, base());
        expect(menu(element).getAttribute('role')).toBe('menu');
        expect(
            topItems(element).map(
                (button) => button.querySelector('.erag-menu__label')?.textContent,
            ),
        ).toEqual(['Bold', 'Preview', 'Row', 'Align']);
        expect(menu(element).querySelectorAll(':scope > [role="separator"]')).toHaveLength(1);
        expect(item(element, 'Bold').querySelector('.erag-menu__shortcut')?.textContent).toBe(
            'Ctrl+B',
        );
        expect(item(element, 'Align').getAttribute('aria-haspopup')).toBe('true');
        expect(item(element, 'Align').querySelector('.erag-menu__arrow')).not.toBeNull();
        expect(item(element, 'Bold').querySelector('svg')).not.toBeNull();
    });

    it('renders children in a nested menu without icons', async () => {
        const { element } = await mountComponent(FloatingMenu, base());
        const nested = element.querySelector('.erag-menu--nested') as HTMLElement;
        expect(nested).not.toBeNull();
        expect(item(element, 'Left').querySelector('svg')).toBeNull();
    });

    it('emits select for a leaf item, including nested ones', async () => {
        const { element, emitted } = await mountComponent(FloatingMenu, base());
        item(element, 'Bold').click();
        item(element, 'Right').click();
        item(element, 'Align').click();
        expect(emitted.select?.map(([selected]) => (selected as MenuItemDefinition).id)).toEqual([
            'bold',
            'right',
        ]);
    });

    it('marks active commands with a check', async () => {
        const { element } = await mountComponent(
            FloatingMenu,
            base({ activeCommands: { bold: true, alignright: true } }),
        );
        expect(item(element, 'Bold').classList.contains('erag-is-active')).toBe(true);
        expect(item(element, 'Bold').querySelector('.erag-menu__check')?.textContent).toBe('✓');
        expect(item(element, 'Right').classList.contains('erag-is-active')).toBe(true);
        expect(item(element, 'Left').classList.contains('erag-is-active')).toBe(false);
    });

    it('disables table-only items outside a table', async () => {
        const outside = await mountComponent(FloatingMenu, base());
        expect(item(outside.element, 'Row').getAttribute('aria-disabled')).toBe('true');
        expect(item(outside.element, 'Row').tabIndex).toBe(-1);
        item(outside.element, 'Row').click();
        expect(outside.emitted.select).toBeUndefined();
        outside.unmount();
        const inside = await mountComponent(FloatingMenu, base({ insideTable: true }));
        expect(item(inside.element, 'Row').getAttribute('aria-disabled')).toBe('false');
    });

    it('disables commands reported unavailable', async () => {
        const { element, emitted } = await mountComponent(
            FloatingMenu,
            base({ availableCommands: { bold: false }, activeCommands: { bold: true } }),
        );
        expect(item(element, 'Bold').getAttribute('aria-disabled')).toBe('true');
        expect(item(element, 'Bold').classList.contains('erag-is-active')).toBe(false);
        item(element, 'Bold').click();
        expect(emitted.select).toBeUndefined();
    });

    it('keeps only read-only actions and submenus usable when locked', async () => {
        const { element, emitted } = await mountComponent(FloatingMenu, base({ locked: true }));
        expect(item(element, 'Bold').getAttribute('aria-disabled')).toBe('true');
        expect(item(element, 'Preview').getAttribute('aria-disabled')).toBe('false');
        expect(item(element, 'Align').getAttribute('aria-disabled')).toBe('false');
        expect(item(element, 'Left').getAttribute('aria-disabled')).toBe('true');
        item(element, 'Preview').click();
        expect(emitted.select).toHaveLength(1);
    });

    it('disables everything when disabled', async () => {
        const { element } = await mountComponent(FloatingMenu, base({ disabled: true }));
        expect(
            [...element.querySelectorAll('.erag-menu__item')].every(
                (button) => button.getAttribute('aria-disabled') === 'true',
            ),
        ).toBe(true);
    });

    it('moves focus between enabled items with arrow, Home and End keys', async () => {
        const { element } = await mountComponent(FloatingMenu, base());
        const [bold, preview, , align] = topItems(element) as HTMLButtonElement[];
        bold?.focus();
        expect(key(bold as HTMLElement, 'ArrowDown').defaultPrevented).toBe(true);
        expect(document.activeElement).toBe(preview);
        key(preview as HTMLElement, 'ArrowDown');
        expect(document.activeElement).toBe(align);
        key(align as HTMLElement, 'ArrowDown');
        expect(document.activeElement).toBe(bold);
        key(bold as HTMLElement, 'ArrowUp');
        expect(document.activeElement).toBe(align);
        key(align as HTMLElement, 'Home');
        expect(document.activeElement).toBe(bold);
        key(bold as HTMLElement, 'End');
        expect(document.activeElement).toBe(align);
    });

    it('activates the focused item with Enter and Space', async () => {
        const { element, emitted } = await mountComponent(FloatingMenu, base());
        key(item(element, 'Bold'), 'Enter');
        key(item(element, 'Preview'), ' ');
        expect(emitted.select?.map(([selected]) => (selected as MenuItemDefinition).id)).toEqual([
            'bold',
            'preview',
        ]);
    });

    it('closes on Escape', async () => {
        const { element, emitted } = await mountComponent(FloatingMenu, base());
        key(item(element, 'Bold'), 'Escape');
        expect(emitted.close).toHaveLength(1);
    });

    it.each(['ArrowRight', 'Enter', ' '])(
        'opens a submenu with %j and focuses its first item',
        async (name) => {
            const { element, emitted } = await mountComponent(FloatingMenu, base());
            const align = item(element, 'Align');
            expect(align.getAttribute('aria-expanded')).toBe('false');
            key(align, name);
            await nextTick();
            expect(align.getAttribute('aria-expanded')).toBe('true');
            expect(align.parentElement?.classList.contains('erag-is-open')).toBe(true);
            expect(document.activeElement).toBe(item(element, 'Left'));
            expect(emitted.select).toBeUndefined();
        },
    );

    it('runs a submenu item once on Enter', async () => {
        const { element, emitted } = await mountComponent(FloatingMenu, base());
        key(item(element, 'Left'), 'Enter');
        expect(emitted.select?.map(([selected]) => (selected as MenuItemDefinition).id)).toEqual([
            'left',
        ]);
    });

    it('keeps arrow keys inside a submenu', async () => {
        const { element } = await mountComponent(FloatingMenu, base());
        item(element, 'Left').focus();
        key(item(element, 'Left'), 'ArrowDown');
        expect(document.activeElement).toBe(item(element, 'Right'));
        key(item(element, 'Right'), 'ArrowDown');
        expect(document.activeElement).toBe(item(element, 'Left'));
    });

    it.each(['Escape', 'ArrowLeft'])(
        'closes only the submenu on %s and focuses its parent item',
        async (name) => {
            const { element, emitted } = await mountComponent(FloatingMenu, base());
            const align = item(element, 'Align');
            key(align, 'ArrowRight');
            await nextTick();
            const event = key(item(element, 'Left'), name);
            await nextTick();
            expect(event.defaultPrevented).toBe(true);
            expect(document.activeElement).toBe(align);
            expect(align.getAttribute('aria-expanded')).toBe('false');
            expect(emitted.close).toBeUndefined();
        },
    );

    it('opens a submenu when its item is clicked', async () => {
        const { element, emitted } = await mountComponent(FloatingMenu, base());
        item(element, 'Align').click();
        await nextTick();
        expect(item(element, 'Align').getAttribute('aria-expanded')).toBe('true');
        expect(emitted.select).toBeUndefined();
    });

    it('keeps the editor selection on mousedown', async () => {
        const { element } = await mountComponent(FloatingMenu, base());
        const event = new MouseEvent('mousedown', { cancelable: true });
        item(element, 'Bold').dispatchEvent(event);
        expect(event.defaultPrevented).toBe(true);
    });

    it('positions itself as fixed when anchored', async () => {
        const anchor = document.createElement('button');
        document.body.append(anchor);
        const { element } = await mountComponent(FloatingMenu, base({ anchor }));
        expect(menu(element).style.position).toBe('fixed');
        anchor.remove();
    });
});
