import { describe, expect, it } from 'vitest';
import { defaultMergeTagConfig, normalizeMergeTagConfig } from '../../src/config/mergeTagConfig';

describe('normalizeMergeTagConfig', () => {
    it.each([undefined, false])('is off with no items for %j', (value) => {
        expect(normalizeMergeTagConfig(value)).toEqual({
            enabled: false,
            limit: defaultMergeTagConfig.limit,
            items: [],
        });
    });

    it.each([
        [true, true],
        [{}, true],
        [{ enabled: true }, true],
        [{ enabled: false }, false],
    ])('reads %j as enabled %j', (value, enabled) => {
        expect(normalizeMergeTagConfig(value).enabled).toBe(enabled);
    });

    it.each([
        [3.9, 3],
        [0, 1],
        [-4, 1],
    ])('turns limit %j into %j', (limit, expected) => {
        expect(normalizeMergeTagConfig({ limit }).limit).toBe(expected);
    });

    it('wraps each value in double braces', () => {
        const { items } = normalizeMergeTagConfig({
            items: [{ value: 'first_name' }, { value: '{{ last_name }}' }, { value: '{city}' }],
        });
        expect(items.map((item) => item.value)).toEqual([
            '{{first_name}}',
            '{{last_name}}',
            '{{city}}',
        ]);
    });

    it('drops items whose value is empty', () => {
        const { items } = normalizeMergeTagConfig({
            items: [{ value: '' }, { value: '  ' }, { value: '{{}}' }, { value: 'name' }],
        });
        expect(items).toEqual([{ value: '{{name}}' }]);
    });

    it('trims name and group, and leaves out blank ones', () => {
        const { items } = normalizeMergeTagConfig({
            items: [
                { value: 'a', name: ' First ', group: ' User ' },
                { value: 'b', name: '  ', group: '' },
            ],
        });
        expect(items).toEqual([
            { value: '{{a}}', name: 'First', group: 'User' },
            { value: '{{b}}' },
        ]);
    });
});
