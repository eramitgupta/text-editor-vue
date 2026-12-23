import { describe, expect, it } from 'vitest';
import { DEFAULT_TOOLBAR, TOOLBAR_ITEMS, parseToolbar } from '../../src/config/toolbarConfig';
import type { EditorToolbarGroup } from '../../src/types';

describe('TOOLBAR_ITEMS', () => {
    it.each(Object.entries(TOOLBAR_ITEMS))('names %s by its key', (key, item) => {
        expect(item.name).toBe(key);
    });

    it('knows every item of the default toolbar', () => {
        const names = DEFAULT_TOOLBAR.split(/[\s|]+/).filter(Boolean);
        expect(names.filter((name) => !(name in TOOLBAR_ITEMS))).toEqual([]);
    });
});

describe('parseToolbar', () => {
    it('gives no groups for false', () => {
        expect(parseToolbar(false)).toEqual([]);
    });

    it('parses the default toolbar for true', () => {
        expect(parseToolbar(true)).toEqual(parseToolbar(DEFAULT_TOOLBAR));
        expect(parseToolbar(true)[0]).toEqual({ name: 'group-0', items: ['undo', 'redo'] });
    });

    it('splits groups on | and items on whitespace', () => {
        expect(parseToolbar('  bold   italic |\tlink ')).toEqual([
            { name: 'group-0', items: ['bold', 'italic'] },
            { name: 'group-1', items: ['link'] },
        ]);
    });

    it('drops unknown items and empty groups, keeping the group index in names', () => {
        expect(parseToolbar('nope | | bold')).toEqual([{ name: 'group-2', items: ['bold'] }]);
    });

    it('copies a group array', () => {
        const groups: EditorToolbarGroup[] = [{ name: 'mine', items: ['bold'] }];
        const parsed = parseToolbar(groups);
        expect(parsed).toEqual(groups);
        parsed[0]?.items.push('italic');
        expect(groups[0]?.items).toEqual(['bold']);
    });
});
