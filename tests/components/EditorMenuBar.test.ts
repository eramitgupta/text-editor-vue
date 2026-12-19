import { describe, expect, it } from 'vitest';
import { h, nextTick } from 'vue';
import EditorMenuBar from '../../src/components/EditorMenuBar.vue';
import { defaultEditorConfig } from '../../src/config/defaultConfig';
import type { MenuItemDefinition } from '../../src/types';
import { mountComponent } from '../helpers/component';

const mergeTags = { enabled: true, limit: 10, items: [{ value: 'name' }] };
const templates = { enabled: true, items: [{ id: 1, label: 'T', content: '<p>T</p>' }] };

function base(props: Record<string, unknown> = {}): Record<string, unknown> {
    return {
        menus: true,
        plugins: [...defaultEditorConfig.plugins],
        disabled: false,
        locked: false,
        activeCommands: {},
        availableCommands: {},
        insideTable: false,
        lineHeightFormats: [
            { label: 'Single', value: '1' },
            { label: 'Double', value: '2' },
        ],
        dateFormats: defaultEditorConfig.dateFormats,
        timeFormats: defaultEditorConfig.timeFormats,
        mergeTags,
        templates,
        mergeTagSidebarOpen: false,
        templateDialogOpen: false,
        ...props,
    };
}

function menuButtons(element: HTMLElement): HTMLButtonElement[] {
    return [...element.querySelectorAll<HTMLButtonElement>('.erag-menubar__button')];
}

function menuButton(element: HTMLElement, label: string): HTMLButtonElement {
    return menuButtons(element).find(
        (button) => button.getAttribute('aria-label') === label,
    ) as HTMLButtonElement;
}

function labels(element: HTMLElement): string[] {
    return menuButtons(element).map((button) => button.getAttribute('aria-label') ?? '');
}

function openMenu(element: HTMLElement): HTMLElement | null {
    return element.querySelector('.erag-menubar__entry > .erag-menu');
}

function menuItem(element: HTMLElement, label: string): HTMLButtonElement | undefined {
    return [...element.querySelectorAll<HTMLButtonElement>('.erag-menu__item')].find(
        (button) => button.querySelector('.erag-menu__label')?.textContent === label,
    );
}

async function open(element: HTMLElement, label: string): Promise<void> {
    menuButton(element, label).click();
    await nextTick();
}

describe('EditorMenuBar', () => {
    it('lists every menu by default', async () => {
        const { element } = await mountComponent(EditorMenuBar, base());
        expect(element.querySelector('[role="menubar"]')?.getAttribute('aria-label')).toBe(
            'Editor menu',
        );
        expect(labels(element)).toEqual([
            'File',
            'Edit',
            'View',
            'Insert',
            'Merge tag',
            'Templates',
            'Format',
            'Tools',
            'Table',
            'Help',
        ]);
    });

    it('lists only the configured menus', async () => {
        const { element } = await mountComponent(EditorMenuBar, base({ menus: ['help', 'file'] }));
        expect(labels(element)).toEqual(['File', 'Help']);
    });

    it('hides merge tags and templates without items or plugin', async () => {
        const { element } = await mountComponent(
            EditorMenuBar,
            base({
                mergeTags: { ...mergeTags, items: [] },
                templates: { ...templates, enabled: false },
            }),
        );
        expect(labels(element)).not.toContain('Merge tag');
        expect(labels(element)).not.toContain('Templates');
    });

    it('hides menu items whose plugin is off', async () => {
        const { element } = await mountComponent(EditorMenuBar, base({ plugins: ['history'] }));
        await open(element, 'Insert');
        expect(menuItem(element, 'Link')).toBeUndefined();
        expect(menuItem(element, 'Image')).toBeUndefined();
        await open(element, 'Insert');
        await open(element, 'Edit');
        expect(menuItem(element, 'Undo')).toBeDefined();
        expect(menuItem(element, 'Find and replace')).toBeUndefined();
    });

    it('opens and closes a menu from its button', async () => {
        const { element, emitted } = await mountComponent(EditorMenuBar, base());
        await open(element, 'File');
        expect(menuButton(element, 'File').getAttribute('aria-expanded')).toBe('true');
        expect(menuButton(element, 'File').classList.contains('erag-is-active')).toBe(true);
        expect(menuItem(element, 'Preview')).toBeDefined();
        expect(emitted.opening).toEqual([['file']]);
        await open(element, 'File');
        expect(openMenu(element)).toBeNull();
        expect(menuButton(element, 'File').getAttribute('aria-expanded')).toBe('false');
    });

    it('switches to another menu', async () => {
        const { element } = await mountComponent(EditorMenuBar, base());
        await open(element, 'File');
        await open(element, 'Help');
        expect(element.querySelectorAll('.erag-menubar__entry > .erag-menu')).toHaveLength(1);
        expect(menuItem(element, 'Shortcuts')).toBeDefined();
    });

    it('emits the selected item and closes', async () => {
        const { element, emitted } = await mountComponent(EditorMenuBar, base());
        await open(element, 'Edit');
        menuItem(element, 'Undo')?.click();
        await nextTick();
        expect(openMenu(element)).toBeNull();
        expect((emitted.select?.[0]?.[0] as MenuItemDefinition).id).toBe('undo');
    });

    it('builds the line height submenu from the formats', async () => {
        const { element, emitted } = await mountComponent(EditorMenuBar, base());
        await open(element, 'Format');
        menuItem(element, 'Double')?.click();
        await nextTick();
        expect(emitted.select?.[0]?.[0]).toMatchObject({ command: 'lineheight', value: '2' });
    });

    it('builds the date/time submenu from the formats', async () => {
        const { element, emitted } = await mountComponent(EditorMenuBar, base());
        await open(element, 'Insert');
        const entry = menuItem(element, 'Date/time')?.parentElement as HTMLElement;
        const options = [
            ...entry.querySelectorAll<HTMLButtonElement>('.erag-menu--nested .erag-menu__item'),
        ];
        expect(options.length).toBe(
            defaultEditorConfig.dateFormats.length + defaultEditorConfig.timeFormats.length,
        );
        options[0]?.click();
        await nextTick();
        expect(emitted.select?.[0]?.[0]).toMatchObject({ command: 'dateTime', value: '0' });
    });

    it('toggles the merge tag sidebar instead of opening a menu', async () => {
        const { element, emitted, setProps } = await mountComponent(EditorMenuBar, base());
        await open(element, 'Merge tag');
        expect(emitted.mergeTagToggle).toHaveLength(1);
        expect(openMenu(element)).toBeNull();
        await setProps({ mergeTagSidebarOpen: true });
        expect(menuButton(element, 'Merge tag').getAttribute('aria-expanded')).toBe('true');
    });

    it('opens the templates dialog instead of a menu', async () => {
        const { element, emitted, setProps } = await mountComponent(EditorMenuBar, base());
        await open(element, 'Templates');
        expect(emitted.templatesOpen).toHaveLength(1);
        expect(openMenu(element)).toBeNull();
        await setProps({ templateDialogOpen: true });
        expect(menuButton(element, 'Templates').getAttribute('aria-expanded')).toBe('true');
    });

    it('closes on Escape and on a pointerdown outside', async () => {
        const { element } = await mountComponent(EditorMenuBar, base());
        await open(element, 'File');
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
        await nextTick();
        expect(openMenu(element)).toBeNull();
        await open(element, 'File');
        menuItem(element, 'Preview')?.dispatchEvent(new Event('pointerdown', { bubbles: true }));
        await nextTick();
        expect(openMenu(element)).not.toBeNull();
        document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
        await nextTick();
        expect(openMenu(element)).toBeNull();
    });

    it('puts focus back on the menu button when Escape closes a focused menu', async () => {
        const { element } = await mountComponent(EditorMenuBar, base());
        await open(element, 'File');
        menuItem(element, 'Preview')?.focus();
        menuItem(element, 'Preview')?.dispatchEvent(
            new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
        );
        await nextTick();
        expect(openMenu(element)).toBeNull();
        expect(document.activeElement).toBe(menuButton(element, 'File'));
    });

    it('passes table, active and locked state to the menu', async () => {
        const { element } = await mountComponent(
            EditorMenuBar,
            base({ locked: true, activeCommands: { bold: true }, insideTable: false }),
        );
        await open(element, 'Format');
        expect(menuItem(element, 'Bold')?.getAttribute('aria-disabled')).toBe('true');
        await open(element, 'Format');
        await open(element, 'Table');
        expect(menuItem(element, 'Delete table')?.getAttribute('aria-disabled')).toBe('true');
    });

    it('is disabled entirely when disabled', async () => {
        const { element, emitted } = await mountComponent(EditorMenuBar, base({ disabled: true }));
        expect(menuButtons(element).every((button) => button.disabled)).toBe(true);
        menuButton(element, 'File').click();
        await nextTick();
        expect(openMenu(element)).toBeNull();
        expect(emitted.opening).toBeUndefined();
    });

    it('renders the end slot', async () => {
        const { element } = await mountComponent(EditorMenuBar, base(), {
            end: () => h('span', { class: 'extra' }, 'Saved'),
        });
        expect(element.querySelector('.erag-menubar__end .extra')?.textContent).toBe('Saved');
    });
});
