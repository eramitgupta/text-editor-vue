import { describe, expect, it } from 'vitest';
import EditorIcon from '../../../src/components/icons/EditorIcon.vue';
import { MENU_DEFINITIONS } from '../../../src/config/menuConfig';
import { resolveMenuItemIcon } from '../../../src/config/menuIcons';
import { TOOLBAR_ITEMS } from '../../../src/config/toolbarConfig';
import type { MenuItemDefinition } from '../../../src/types';
import { mountComponent } from '../../helpers/component';

async function iconMarkup(name: string): Promise<string> {
    const { element, unmount } = await mountComponent(EditorIcon, { name });
    const markup = element.querySelector('svg')?.innerHTML ?? '';
    unmount();
    return markup;
}

function menuItems(items: MenuItemDefinition[]): MenuItemDefinition[] {
    return items.flatMap((item) => [item, ...menuItems(item.children ?? [])]);
}

describe('EditorIcon', () => {
    it('renders a decorative 20px svg by default', async () => {
        const { element } = await mountComponent(EditorIcon, { name: 'bold' });
        const svg = element.querySelector('svg') as SVGElement;
        expect(svg.classList.contains('erag-icon')).toBe(true);
        expect(svg.getAttribute('aria-hidden')).toBe('true');
        expect(svg.getAttribute('width')).toBe('20');
        expect(svg.getAttribute('height')).toBe('20');
        expect(svg.getAttribute('viewBox')).toBe('0 0 24 24');
    });

    it('honours a custom size', async () => {
        const { element } = await mountComponent(EditorIcon, { name: 'bold', size: 12 });
        expect(element.querySelector('svg')?.getAttribute('width')).toBe('12');
        expect(element.querySelector('svg')?.getAttribute('height')).toBe('12');
    });

    it('draws a different shape per icon name', async () => {
        const bold = await iconMarkup('bold');
        const italic = await iconMarkup('italic');
        expect(bold).toContain('<path');
        expect(bold).not.toBe(italic);
    });

    it('falls back to a three-dot icon for unknown names', async () => {
        const fallback = await iconMarkup('no-such-icon');
        expect(fallback.match(/<circle/g)).toHaveLength(3);
        expect(await iconMarkup('more')).toBe(fallback);
    });

    it('updates when the name changes', async () => {
        const { element, setProps } = await mountComponent(EditorIcon, { name: 'bold' });
        const before = element.innerHTML;
        await setProps({ name: 'undo' });
        expect(element.innerHTML).not.toBe(before);
    });

    it('has a real icon for every toolbar button except More', async () => {
        const fallback = await iconMarkup('no-such-icon');
        for (const item of Object.values(TOOLBAR_ITEMS)) {
            if (!item.icon || item.name === 'more') continue;
            expect(await iconMarkup(item.icon), item.name).not.toBe(fallback);
        }
    });

    it('has a real icon for every menu and menu item', async () => {
        const fallback = await iconMarkup('no-such-icon');
        for (const menu of MENU_DEFINITIONS) {
            expect(await iconMarkup(menu.icon), menu.name).not.toBe(fallback);
            for (const item of menuItems(menu.items)) {
                if (item.separator) continue;
                expect(await iconMarkup(resolveMenuItemIcon(item)), item.id).not.toBe(fallback);
            }
        }
    });
});
