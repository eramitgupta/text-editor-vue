import { describe, expect, it } from 'vitest';
import type { DateTimeFormatOption } from '../../src/types';
import { formatDateTime, mergeDateTimeFormats } from '../../src/utils/dateTime';

const date = (label: string): DateTimeFormatOption => ({ label, type: 'date' });
const time = (label: string): DateTimeFormatOption => ({ label, type: 'time' });

describe('mergeDateTimeFormats', () => {
    it('interleaves formats, time first at each position', () => {
        const merged = mergeDateTimeFormats([date('d1'), date('d2')], [time('t1'), time('t2')]);
        expect(merged.map((option) => option.label)).toEqual(['t1', 'd1', 't2', 'd2']);
    });

    it('appends the remainder of the longer list', () => {
        const merged = mergeDateTimeFormats([date('d1'), date('d2'), date('d3')], [time('t1')]);
        expect(merged.map((option) => option.label)).toEqual(['t1', 'd1', 'd2', 'd3']);
    });

    it('returns an empty list for empty input', () => {
        expect(mergeDateTimeFormats([], [])).toEqual([]);
    });
});

describe('formatDateTime', () => {
    it('formats iso-date as a zero-padded local YYYY-MM-DD', () => {
        const value = new Date(2024, 0, 5, 23, 59);
        expect(formatDateTime({ label: 'ISO', type: 'date', format: 'iso-date' }, value)).toBe(
            '2024-01-05',
        );
    });

    it('uses Intl.DateTimeFormat with the given options otherwise', () => {
        const value = new Date(2024, 10, 20, 14, 7, 9);
        const options: Intl.DateTimeFormatOptions = {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
            hour12: false,
        };
        expect(formatDateTime({ label: 'Time', type: 'time', options }, value)).toBe(
            new Intl.DateTimeFormat(undefined, options).format(value),
        );
    });
});
