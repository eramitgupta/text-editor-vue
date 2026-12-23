import { describe, expect, it } from 'vitest';
import { MENU_DEFINITIONS } from '../../src/config/menuConfig';
import { DIALOG_SHORTCUTS, KEYBOARD_SHORTCUTS } from '../../src/constants/keyboardShortcuts';
import type { MenuItemDefinition } from '../../src/types';

function flatten(items: MenuItemDefinition[]): MenuItemDefinition[] {
    return items.flatMap((item) => [item, ...flatten(item.children ?? [])]);
}

const menuItems = MENU_DEFINITIONS.flatMap((menu) => flatten(menu.items));
const menuCommands = new Set(menuItems.map((item) => item.command));
const menuDialogs = new Set(menuItems.map((item) => item.dialog));

describe('KEYBOARD_SHORTCUTS', () => {
    it.each(Object.keys(KEYBOARD_SHORTCUTS))('writes %s as lowercase mod+[shift+]key', (key) => {
        expect(key).toMatch(/^mod\+(shift\+)?[a-z0-9]$/u);
    });

    it.each(Object.entries(KEYBOARD_SHORTCUTS).filter(([, id]) => !DIALOG_SHORTCUTS.has(id)))(
        '%s runs a command the menu has (%s)',
        (_, command) => {
            expect(menuCommands.has(command)).toBe(true);
        },
    );
});

describe('DIALOG_SHORTCUTS', () => {
    it.each([...DIALOG_SHORTCUTS])('%s is bound to a key and opens a menu dialog', (dialog) => {
        expect(Object.values(KEYBOARD_SHORTCUTS)).toContain(dialog);
        expect(menuDialogs.has(dialog)).toBe(true);
    });
});
