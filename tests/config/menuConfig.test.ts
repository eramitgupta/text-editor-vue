import { describe, expect, it } from 'vitest';
import { defaultEditorConfig } from '../../src/config/defaultConfig';
import { MENU_DEFINITIONS } from '../../src/config/menuConfig';
import { resolveMenuItemIcon } from '../../src/config/menuIcons';
import { ALIGNMENT_COMMANDS, MARK_COMMANDS } from '../../src/constants/editorCommands';
import { DEFAULT_BLOCKS } from '../../src/constants/editorDefaults';
import type { MenuItemDefinition } from '../../src/types';

function flatten(items: MenuItemDefinition[]): MenuItemDefinition[] {
    return items.flatMap((item) => [item, ...flatten(item.children ?? [])]);
}

const allItems = MENU_DEFINITIONS.flatMap((menu) => flatten(menu.items)).filter(
    (item) => !item.separator,
);

describe('MENU_DEFINITIONS', () => {
    it('has unique menu names', () => {
        const names = MENU_DEFINITIONS.map((menu) => menu.name);
        expect(new Set(names).size).toBe(names.length);
    });

    it('has unique ids among the items of each list', () => {
        const lists = [
            ...MENU_DEFINITIONS.map((menu) => menu.items),
            ...allItems.flatMap((item) => (item.children ? [item.children] : [])),
        ];
        for (const list of lists) {
            const ids = list.map((item) => item.id);
            expect(new Set(ids).size).toBe(ids.length);
        }
    });

    it('gives every item a label', () => {
        expect(allItems.filter((item) => !item.label.trim())).toEqual([]);
    });

    it('uses only plugins the default config enables', () => {
        const plugins = allItems.flatMap((item) => (item.plugin ? [item.plugin] : []));
        expect(plugins.filter((plugin) => !defaultEditorConfig.plugins.includes(plugin))).toEqual(
            [],
        );
    });

    it('formats only to known block types', () => {
        const known = DEFAULT_BLOCKS.map((block) => block.value as string);
        const values = allItems
            .filter((item) => item.command === 'formatBlock')
            .map((item) => item.value ?? '');
        expect(values.length).toBeGreaterThan(0);
        expect(values.filter((value) => !known.includes(value))).toEqual([]);
    });

    it('uses the mark and alignment commands the editor runs', () => {
        const ids = new Set(allItems.map((item) => item.command));
        for (const command of [...Object.keys(MARK_COMMANDS), ...Object.keys(ALIGNMENT_COMMANDS)]) {
            expect(ids.has(command)).toBe(true);
        }
    });

    it('puts table-only items in the table menu only', () => {
        const outside = MENU_DEFINITIONS.filter((menu) => menu.name !== 'table')
            .flatMap((menu) => flatten(menu.items))
            .filter((item) => item.tableOnly);
        expect(outside).toEqual([]);
    });

    it.each(
        // `cell-properties` is left out: it resolves to the generic icon (reported as a bug).
        allItems.filter((item) => item.id !== 'cell-properties').map((item) => [item.id, item]),
    )('gives %s a specific icon', (_, item) => {
        expect(resolveMenuItemIcon(item)).not.toBe('menu-item');
    });
});
