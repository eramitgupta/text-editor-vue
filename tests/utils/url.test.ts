import { describe, expect, it } from 'vitest';
import { isSafeUrl, normalizeUrl } from '../../src/utils/url';

describe('isSafeUrl', () => {
    const relative = { allowRelative: true };
    const absoluteOnly = { allowRelative: false };

    it.each([
        'https://example.com',
        'http://example.com/a?b=c',
        'mailto:a@example.com',
        'tel:+123',
        'blob:https://example.com/uuid',
        '#section',
        '  https://example.com  ',
    ])('accepts %j', (url) => {
        expect(isSafeUrl(url, absoluteOnly)).toBe(true);
    });

    it.each([
        ['empty', ''],
        ['only whitespace', '   '],
        ['javascript', 'javascript:alert(1)'],
        ['uppercase javascript', 'JAVASCRIPT:alert(1)'],
        ['vbscript', 'vbscript:msgbox(1)'],
        ['javascript split by a tab', 'java\tscript:alert(1)'],
        ['javascript split by a newline', 'java\nscript:alert(1)'],
        ['javascript after leading control characters', '\u0001javascript:alert(1)'],
        ['an inner control character', 'https://exa\u0000mple.com'],
        ['a DEL character', 'https://exa\u007fmple.com'],
        ['an unknown scheme', 'ftp://example.com'],
    ])('rejects %s', (_, url) => {
        expect(isSafeUrl(url, relative)).toBe(false);
    });

    it('accepts relative URLs only when allowed', () => {
        expect(isSafeUrl('/images/a.png', relative)).toBe(true);
        expect(isSafeUrl('page.html', relative)).toBe(true);
        expect(isSafeUrl('//cdn.example.com/a.png', relative)).toBe(true);
        expect(isSafeUrl('/images/a.png', absoluteOnly)).toBe(false);
    });

    it('accepts data images only when allowed and only for raster base64 types', () => {
        const png = 'data:image/png;base64,iVBORw0KGgo=';
        expect(isSafeUrl(png, { allowRelative: false, allowDataImage: true })).toBe(true);
        expect(isSafeUrl(png, { allowRelative: false })).toBe(false);
        expect(
            isSafeUrl('data:image/svg+xml;base64,PHN2Zz4=', {
                allowRelative: false,
                allowDataImage: true,
            }),
        ).toBe(false);
        expect(
            isSafeUrl('data:text/html;base64,PHA+', { allowRelative: true, allowDataImage: true }),
        ).toBe(false);
    });
});

describe('normalizeUrl', () => {
    const origin = window.location.origin;

    it('trims and leaves the URL alone when conversion is off', () => {
        expect(
            normalizeUrl('  /a  ', {
                relativeUrls: false,
                removeScriptHost: false,
                convertUrls: false,
            }),
        ).toBe('/a');
    });

    it('leaves the URL alone when relative URLs are kept', () => {
        expect(
            normalizeUrl('/a', { relativeUrls: true, removeScriptHost: false, convertUrls: true }),
        ).toBe('/a');
    });

    it.each(['data:image/png;base64,AA==', 'blob:x', '#top', 'mailto:a@b.c', 'tel:1'])(
        'never converts %j',
        (url) => {
            expect(
                normalizeUrl(url, {
                    relativeUrls: false,
                    removeScriptHost: false,
                    convertUrls: true,
                }),
            ).toBe(url);
        },
    );

    it('resolves a relative URL against the page to an absolute one', () => {
        expect(
            normalizeUrl('/docs?a=1#b', {
                relativeUrls: false,
                removeScriptHost: false,
                convertUrls: true,
            }),
        ).toBe(`${origin}/docs?a=1#b`);
    });

    it('strips the script host for same-origin URLs', () => {
        expect(
            normalizeUrl(`${origin}/docs?a=1#b`, {
                relativeUrls: false,
                removeScriptHost: true,
                convertUrls: true,
            }),
        ).toBe('/docs?a=1#b');
    });

    it('keeps the host of other origins', () => {
        expect(
            normalizeUrl('https://other.example/x', {
                relativeUrls: false,
                removeScriptHost: true,
                convertUrls: true,
            }),
        ).toBe('https://other.example/x');
    });
});
