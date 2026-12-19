import { describe, expect, it } from 'vitest';
import { EMOJIS, EMOJI_CATEGORIES } from '../../src/constants/emojis';

describe('EMOJIS', () => {
    it('has no duplicate emoji', () => {
        const values = EMOJIS.map((emoji) => emoji.value);
        expect(new Set(values).size).toBe(values.length);
    });

    it('has no duplicate label', () => {
        const labels = EMOJIS.map((emoji) => emoji.label);
        expect(new Set(labels).size).toBe(labels.length);
    });

    it('names every emoji', () => {
        expect(EMOJIS.filter((emoji) => !emoji.value.trim() || !emoji.label.trim())).toEqual([]);
    });

    it('files every emoji under a listed category', () => {
        expect(EMOJIS.filter((emoji) => !EMOJI_CATEGORIES.includes(emoji.category))).toEqual([]);
    });
});

describe('EMOJI_CATEGORIES', () => {
    it('starts with All', () => {
        expect(EMOJI_CATEGORIES[0]).toBe('All');
    });

    it.each(EMOJI_CATEGORIES.filter((category) => category !== 'All'))(
        '%s has emoji',
        (category) => {
            expect(EMOJIS.some((emoji) => emoji.category === category)).toBe(true);
        },
    );

    it('has no duplicates', () => {
        expect(new Set(EMOJI_CATEGORIES).size).toBe(EMOJI_CATEGORIES.length);
    });
});
