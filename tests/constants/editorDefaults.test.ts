import { describe, expect, it } from 'vitest';
import {
    DEFAULT_ALLOWED_ATTRIBUTES,
    DEFAULT_ALLOWED_TAGS,
    DEFAULT_BLOCKS,
    DEFAULT_COLORS,
    DEFAULT_FONT_FAMILIES,
    DEFAULT_FONT_SIZES,
    DEFAULT_LINE_HEIGHTS,
} from '../../src/constants/editorDefaults';

function duplicates(values: readonly string[]): string[] {
    return values.filter((value, index) => values.indexOf(value) !== index);
}

describe('editor defaults', () => {
    it('has no duplicate colours, all as 6-digit hex', () => {
        expect(duplicates(DEFAULT_COLORS)).toEqual([]);
        expect(DEFAULT_COLORS.filter((color) => !/^#[0-9a-f]{6}$/u.test(color))).toEqual([]);
    });

    it.each([
        ['font families', DEFAULT_FONT_FAMILIES],
        ['font sizes', DEFAULT_FONT_SIZES],
        ['line heights', DEFAULT_LINE_HEIGHTS],
        ['blocks', DEFAULT_BLOCKS],
    ])('has no duplicate %s and labels each one', (_, options) => {
        expect(duplicates(options.map((option) => option.value))).toEqual([]);
        expect(options.filter((option) => !option.label.trim())).toEqual([]);
    });

    it('allows each tag once', () => {
        expect(duplicates(DEFAULT_ALLOWED_TAGS)).toEqual([]);
    });

    it('allows block types as tags', () => {
        expect(
            DEFAULT_BLOCKS.filter((block) => !DEFAULT_ALLOWED_TAGS.includes(block.value)),
        ).toEqual([]);
    });

    it('lists attributes only for allowed tags', () => {
        const tags = Object.keys(DEFAULT_ALLOWED_ATTRIBUTES).filter((tag) => tag !== '*');
        expect(tags.filter((tag) => !DEFAULT_ALLOWED_TAGS.includes(tag))).toEqual([]);
    });

    it('allows no event handler attributes', () => {
        const attributes = Object.values(DEFAULT_ALLOWED_ATTRIBUTES).flat();
        expect(attributes.filter((name) => name.startsWith('on'))).toEqual([]);
    });
});
