import { describe, expect, it } from 'vitest';
import { resolveMenuItemIcon } from '../../src/config/menuIcons';

describe('resolveMenuItemIcon', () => {
    it('uses the explicit icon first', () => {
        expect(resolveMenuItemIcon({ id: 'x', label: 'X', icon: 'star', command: 'bold' })).toBe(
            'star',
        );
    });

    it('uses the command icon', () => {
        expect(resolveMenuItemIcon({ id: 'x', label: 'X', command: 'deleteRow' })).toBe('trash');
    });

    it('prefers the command icon over the dialog icon', () => {
        expect(resolveMenuItemIcon({ id: 'x', label: 'X', command: 'bold', dialog: 'emoji' })).toBe(
            'bold',
        );
    });

    it('falls back to the dialog icon when the command has none', () => {
        expect(
            resolveMenuItemIcon({
                id: 'x',
                label: 'X',
                command: 'unknown',
                dialog: 'find-replace',
            }),
        ).toBe('search');
    });

    it('gives Cell properties the table icon', () => {
        expect(
            resolveMenuItemIcon({
                id: 'cell-properties',
                label: 'Cell properties',
                dialog: 'cell-properties',
            }),
        ).toBe('table');
    });

    it('falls back to the icon of the item id', () => {
        expect(resolveMenuItemIcon({ id: 'date-time', label: 'Date/time' })).toBe('calendar');
    });

    it('falls back to the generic icon', () => {
        expect(resolveMenuItemIcon({ id: 'unknown', label: 'X', dialog: 'unknown' })).toBe(
            'menu-item',
        );
    });
});
