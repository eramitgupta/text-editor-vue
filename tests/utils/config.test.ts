import { describe, expect, it } from 'vitest';
import { defaultEditorConfig } from '../../src/config/defaultConfig';
import { deepMerge, normalizeEditorConfig } from '../../src/utils/config';

describe('deepMerge', () => {
    it('overrides scalar values and keeps the rest', () => {
        expect(deepMerge({ a: 1, b: 2 }, { b: 3 })).toEqual({ a: 1, b: 3 });
    });

    it('skips undefined overrides', () => {
        expect(deepMerge<{ a?: number | undefined }>({ a: 1 }, { a: undefined })).toEqual({ a: 1 });
    });

    it('merges nested plain objects at every depth', () => {
        const base = { outer: { keep: 1, inner: { x: 1, y: 2 } } };
        expect(deepMerge(base, { outer: { inner: { y: 3 } } } as Partial<typeof base>)).toEqual({
            outer: { keep: 1, inner: { x: 1, y: 3 } },
        });
    });

    it('replaces arrays with a copy instead of merging them', () => {
        const list = [3];
        const merged = deepMerge({ list: [1, 2] }, { list });
        expect(merged.list).toEqual([3]);
        expect(merged.list).not.toBe(list);
    });

    it('copies nested arrays too', () => {
        const list = ['b'];
        const merged = deepMerge({ nested: { list: ['a'] } }, { nested: { list } });
        expect(merged.nested.list).toEqual(['b']);
        expect(merged.nested.list).not.toBe(list);
    });

    it('does not mutate the base object', () => {
        const base = { nested: { a: 1 } };
        deepMerge(base, { nested: { a: 2 } });
        expect(base).toEqual({ nested: { a: 1 } });
    });

    it('replaces an object with a non-object value', () => {
        expect(deepMerge<{ a: unknown }>({ a: { b: 1 } }, { a: 'flat' })).toEqual({ a: 'flat' });
    });
});

describe('normalizeEditorConfig', () => {
    it('returns a copy of the defaults when no init is given', () => {
        const config = normalizeEditorConfig();
        expect(config).toEqual(defaultEditorConfig);
        expect(config).not.toBe(defaultEditorConfig);
    });

    it('applies user values over the defaults', () => {
        const config = normalizeEditorConfig({ height: 600, placeholder: 'Type' });
        expect(config.height).toBe(600);
        expect(config.placeholder).toBe('Type');
        expect(config.minHeight).toBe(defaultEditorConfig.minHeight);
    });

    it.each([
        ['content_style', 'contentStyle', 'p{color:red}'],
        ['font_size_formats', 'fontSizeFormats', ['10px']],
        ['images_upload_url', 'imagesUploadUrl', '/upload'],
        ['automatic_uploads', 'automaticUploads', false],
        ['relative_urls', 'relativeUrls', false],
        ['remove_script_host', 'removeScriptHost', true],
        ['convert_urls', 'convertUrls', false],
    ])('maps the %s alias to %s', (alias, camel, value) => {
        const config = normalizeEditorConfig({ [alias]: value }) as unknown as Record<
            string,
            unknown
        >;
        expect(config[camel]).toEqual(value);
        expect(alias in config).toBe(false);
    });

    it('prefers the camelCase option over its alias', () => {
        const config = normalizeEditorConfig({ contentStyle: 'camel', content_style: 'snake' });
        expect(config.contentStyle).toBe('camel');
    });

    it('normalizes mentions, merge tags and templates', () => {
        const config = normalizeEditorConfig({
            mentions: true,
            mergeTags: { items: [{ value: 'first_name' }] },
            templates: true,
        });
        expect(config.mentions.enabled).toBe(true);
        expect(config.mergeTags.enabled).toBe(true);
        expect(config.mergeTags.items).toEqual([{ value: '{{first_name}}' }]);
        expect(config.templates).toEqual({ enabled: true, items: [] });
    });

    it('keeps mentions, merge tags and templates disabled when not configured', () => {
        const config = normalizeEditorConfig({ height: 300 });
        expect(config.mentions.enabled).toBe(false);
        expect(config.mergeTags.enabled).toBe(false);
        expect(config.templates.enabled).toBe(false);
    });
});
