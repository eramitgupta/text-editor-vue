import { describe, expect, it } from 'vitest';
import {
    ALL_SPECIAL_CHARACTERS,
    SPECIAL_CHARACTER_CATEGORIES,
} from '../../src/constants/specialCharacters';

describe('SPECIAL_CHARACTER_CATEGORIES', () => {
    it('has unique category names', () => {
        const names = SPECIAL_CHARACTER_CATEGORIES.map((category) => category.name);
        expect(new Set(names).size).toBe(names.length);
    });

    it.each(SPECIAL_CHARACTER_CATEGORIES.map((category) => [category.name, category]))(
        '%s has characters',
        (_, category) => {
            expect(category.items.length).toBeGreaterThan(0);
        },
    );
});

describe('ALL_SPECIAL_CHARACTERS', () => {
    it('holds every category item in order', () => {
        expect(ALL_SPECIAL_CHARACTERS).toEqual(
            SPECIAL_CHARACTER_CATEGORIES.flatMap((category) => category.items),
        );
    });

    it('has no duplicate character', () => {
        const values = ALL_SPECIAL_CHARACTERS.map((item) => item.value);
        expect(new Set(values).size).toBe(values.length);
    });

    it('has no duplicate name', () => {
        const labels = ALL_SPECIAL_CHARACTERS.map((item) => item.label);
        expect(new Set(labels).size).toBe(labels.length);
    });

    it('holds one character per item', () => {
        expect(ALL_SPECIAL_CHARACTERS.filter((item) => [...item.value].length !== 1)).toEqual([]);
    });

    it('gives every character its own name, not the category fallback', () => {
        expect(
            ALL_SPECIAL_CHARACTERS.filter(
                (item) =>
                    !item.label.trim() ||
                    item.label === item.category ||
                    /^Greek (capital|small)$/u.test(item.label),
            ),
        ).toEqual([]);
    });

    it('names accented Latin letters by base letter and accent', () => {
        const latin = ALL_SPECIAL_CHARACTERS.filter(
            (item) => item.category === 'Extended Latin character',
        );
        expect(latin.find((item) => item.value === 'À')?.label).toBe('Capital A with grave');
        expect(latin.find((item) => item.value === 'ç')?.label).toBe('Small c with cedilla');
        expect(latin.filter((item) => /\s{2}|with\s*$/u.test(item.label))).toEqual([]);
    });
});
