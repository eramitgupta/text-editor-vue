import { describe, expect, it } from 'vitest';
import { defaultMentionConfig, normalizeMentionConfig } from '../../src/config/mentionConfig';

const defaults = {
    minimumCharacters: defaultMentionConfig.minimumCharacters,
    debounce: defaultMentionConfig.debounce,
    limit: defaultMentionConfig.limit,
};

describe('normalizeMentionConfig', () => {
    it.each([undefined, false])('is off with defaults for %j', (value) => {
        expect(normalizeMentionConfig(value)).toEqual({ enabled: false, ...defaults });
    });

    it('is on with defaults for true', () => {
        expect(normalizeMentionConfig(true)).toEqual({ enabled: true, ...defaults });
    });

    it.each([
        [{ enabled: true }, true],
        [{ enabled: false }, false],
        [{}, false],
    ])('reads enabled from %j as %j', (value, enabled) => {
        expect(normalizeMentionConfig(value).enabled).toBe(enabled);
    });

    it('floors the numbers', () => {
        expect(
            normalizeMentionConfig({ minimumCharacters: 2.7, debounce: 150.9, limit: 4.2 }),
        ).toEqual({ enabled: false, minimumCharacters: 2, debounce: 150, limit: 4 });
    });

    it('clamps negative numbers and keeps the limit at least 1', () => {
        expect(normalizeMentionConfig({ minimumCharacters: -3, debounce: -1, limit: 0 })).toEqual({
            enabled: false,
            minimumCharacters: 0,
            debounce: 0,
            limit: 1,
        });
    });

    it('keeps the items when given', () => {
        const items = [{ id: 1, label: 'Ada' }];
        expect(normalizeMentionConfig({ enabled: true, items }).items).toBe(items);
    });

    it('leaves items out when not given', () => {
        expect('items' in normalizeMentionConfig({ enabled: true })).toBe(false);
    });
});
