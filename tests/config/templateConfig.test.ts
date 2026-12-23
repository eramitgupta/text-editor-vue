import { describe, expect, it } from 'vitest';
import { normalizeEditorTemplatesConfig } from '../../src/config/templateConfig';

describe('normalizeEditorTemplatesConfig', () => {
    it.each([
        [undefined, false],
        [false, false],
        [true, true],
        [{}, true],
        [{ enabled: true }, true],
        [{ enabled: false }, false],
    ])('reads %j as enabled %j', (value, enabled) => {
        expect(normalizeEditorTemplatesConfig(value)).toEqual({ enabled, items: [] });
    });

    it('copies the items', () => {
        const item = { id: 1, label: 'Letter', content: '<p>Hi</p>' };
        const { items } = normalizeEditorTemplatesConfig({ items: [item] });
        expect(items).toEqual([item]);
        expect(items[0]).not.toBe(item);
    });
});
