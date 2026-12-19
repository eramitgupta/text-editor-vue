import { describe, expect, it } from 'vitest';
import { defaultEditorConfig } from '../../src/config/defaultConfig';
import { TOOLBAR_ITEMS } from '../../src/config/toolbarConfig';
import { DEFAULT_BLOCKS } from '../../src/constants/editorDefaults';

describe('defaultEditorConfig', () => {
    it('starts with mentions, merge tags and templates off', () => {
        expect(defaultEditorConfig.mentions.enabled).toBe(false);
        expect(defaultEditorConfig.mergeTags.enabled).toBe(false);
        expect(defaultEditorConfig.templates.enabled).toBe(false);
    });

    it('copies the default block formats', () => {
        expect(defaultEditorConfig.blockFormats).toEqual([...DEFAULT_BLOCKS]);
        expect(defaultEditorConfig.blockFormats).not.toBe(DEFAULT_BLOCKS);
    });

    it('lists each plugin once', () => {
        const { plugins } = defaultEditorConfig;
        expect(new Set(plugins).size).toBe(plugins.length);
    });

    it('enables every plugin a toolbar item needs', () => {
        const needed = Object.values(TOOLBAR_ITEMS).flatMap((item) =>
            item.plugin ? [item.plugin] : [],
        );
        const enabled: string[] = defaultEditorConfig.plugins;
        expect(needed.filter((plugin) => !enabled.includes(plugin))).toEqual([]);
    });

    it('keeps the minimum height within the height', () => {
        expect(Number(defaultEditorConfig.minHeight)).toBeLessThanOrEqual(
            Number(defaultEditorConfig.height),
        );
    });

    it('accepts only image formats', () => {
        expect(
            defaultEditorConfig.acceptedFormats.every((format) => format.startsWith('image/')),
        ).toBe(true);
    });

    it('labels every date and time format with the matching type', () => {
        expect(defaultEditorConfig.dateFormats.every((format) => format.type === 'date')).toBe(
            true,
        );
        expect(defaultEditorConfig.timeFormats.every((format) => format.type === 'time')).toBe(
            true,
        );
    });
});
