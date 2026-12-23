import { describe, expect, it } from 'vitest';
import { cssUnit, pixelValue } from '../../src/utils/units';

describe('cssUnit', () => {
    it.each([
        [120, '120px'],
        [0, '0px'],
        [-5, '0px'],
        ['50%', '50%'],
        ['10em', '10em'],
        ['', undefined],
        [undefined, undefined],
    ])('turns %j into %j', (value, expected) => {
        expect(cssUnit(value)).toBe(expected);
    });
});

describe('pixelValue', () => {
    it.each([
        [42, 0, 42],
        ['320px', 0, 320],
        ['12.5', 0, 12.5],
        ['auto', 7, 7],
        [undefined, 9, 9],
        [Number.NaN, 3, 3],
        [Number.POSITIVE_INFINITY, 4, 4],
    ])('reads %j (fallback %j) as %j', (value, fallback, expected) => {
        expect(pixelValue(value, fallback)).toBe(expected);
    });
});
