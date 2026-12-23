import { describe, expect, it } from 'vitest';
import { shallowRef } from 'vue';
import { useEditorConfig } from '../../src/composables/useEditorConfig';
import type { EditorInit } from '../../src/types';

describe('useEditorConfig', () => {
    it('falls back to the default configuration', () => {
        const config = useEditorConfig(undefined);

        expect(config.value.height).toBe(420);
        expect(config.value.minHeight).toBe(240);
        expect(config.value.sanitize).toBe(true);
        expect(config.value.acceptedFormats).toContain('image/png');
        expect(config.value.mentions.enabled).toBe(false);
        expect(config.value.mergeTags.enabled).toBe(false);
    });

    it('overrides defaults with the given options', () => {
        const config = useEditorConfig({ height: 600, placeholder: 'Type here', sanitize: false });

        expect(config.value.height).toBe(600);
        expect(config.value.placeholder).toBe('Type here');
        expect(config.value.sanitize).toBe(false);
        expect(config.value.minHeight).toBe(240);
    });

    it('starts headless without the built-in interface and fixed height', () => {
        const config = useEditorConfig({ headless: true });

        expect(config.value).toMatchObject({
            headless: true,
            height: 'auto',
            minHeight: 0,
            menubar: false,
            toolbar: false,
            statusbar: false,
            resize: false,
        });
        expect(config.value.placeholder).toBe('Write something...');
    });

    it('lets init options win over the headless defaults', () => {
        const config = useEditorConfig({ headless: true, statusbar: true, minHeight: 200 });

        expect(config.value.statusbar).toBe(true);
        expect(config.value.minHeight).toBe(200);
        expect(config.value.toolbar).toBe(false);
    });

    it('maps snake_case aliases to their camelCase options', () => {
        const config = useEditorConfig({
            images_upload_url: '/upload',
            relative_urls: false,
            automatic_uploads: false,
        });

        expect(config.value.imagesUploadUrl).toBe('/upload');
        expect(config.value.relativeUrls).toBe(false);
        expect(config.value.automaticUploads).toBe(false);
        expect(config.value).not.toHaveProperty('images_upload_url');
    });

    it('prefers the camelCase option over its alias', () => {
        const config = useEditorConfig({ imagesUploadUrl: '/camel', images_upload_url: '/snake' });

        expect(config.value.imagesUploadUrl).toBe('/camel');
    });

    it('normalizes mention and merge tag settings', () => {
        const config = useEditorConfig({
            mentions: { enabled: true, debounce: 50.7, limit: 0 },
            mergeTags: { items: [{ value: 'first_name', name: ' First ' }, { value: '{{ }}' }] },
        });

        expect(config.value.mentions).toMatchObject({ enabled: true, debounce: 50, limit: 1 });
        expect(config.value.mergeTags.enabled).toBe(true);
        expect(config.value.mergeTags.items).toEqual([{ value: '{{first_name}}', name: 'First' }]);
    });

    it('does not share the default arrays with the result', () => {
        const config = useEditorConfig({ acceptedFormats: ['image/png'] });
        const defaults = useEditorConfig(undefined);

        expect(config.value.acceptedFormats).toEqual(['image/png']);
        expect(defaults.value.acceptedFormats).toContain('image/jpeg');
    });

    it('recomputes when a ref or getter source changes', () => {
        const init = shallowRef<EditorInit | undefined>({ height: 300 });
        const fromRef = useEditorConfig(init);
        const fromGetter = useEditorConfig(() => init.value);
        expect(fromRef.value.height).toBe(300);

        init.value = { height: 500 };

        expect(fromRef.value.height).toBe(500);
        expect(fromGetter.value.height).toBe(500);
    });
});
