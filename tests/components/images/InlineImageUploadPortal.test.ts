import { describe, expect, it } from 'vitest';
import { nextTick } from 'vue';
import InlineImageUploadPortal from '../../../src/components/images/InlineImageUploadPortal.vue';
import { normalizeEditorConfig } from '../../../src/utils/config';
import { mountComponent } from '../../helpers/component';

const idle = { progress: 0, loading: false, error: '', previewUrl: '' };

function target(): HTMLElement {
    const element = document.createElement('span');
    document.body.append(element);
    return element;
}

function byLabel(element: HTMLElement, label: string): HTMLButtonElement | null {
    return element.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`);
}

describe('InlineImageUploadPortal', () => {
    it('renders nothing without a target', async () => {
        const { element } = await mountComponent(InlineImageUploadPortal, {
            target: null,
            config: normalizeEditorConfig(),
            state: idle,
            error: '',
        });
        expect(element.querySelector('.erag-inline-image-upload-portal')).toBeNull();
    });

    it('renders a fixed-position upload panel for a target', async () => {
        const { element } = await mountComponent(InlineImageUploadPortal, {
            target: target(),
            config: normalizeEditorConfig(),
            state: idle,
            error: '',
        });
        const portal = element.querySelector('.erag-inline-image-upload-portal') as HTMLElement;
        expect(portal.style.position).toBe('fixed');
        expect(portal.querySelector('.erag-inline-image-upload')).not.toBeNull();
    });

    it('passes the config, upload state and error to the panel', async () => {
        const { element } = await mountComponent(InlineImageUploadPortal, {
            target: target(),
            config: normalizeEditorConfig({
                acceptedFormats: ['image/gif'],
                imageUrlInput: false,
            }),
            state: { ...idle, loading: true, progress: 30 },
            error: 'Failed',
        });
        expect(element.querySelector<HTMLInputElement>('input[type="file"]')?.accept).toBe(
            'image/gif',
        );
        expect(byLabel(element, 'Upload from URL')).toBeNull();
        expect(
            element.querySelector('.erag-inline-image-upload__progress-label')?.textContent?.trim(),
        ).toBe('30%');
        expect(element.querySelector('[role="alert"]')?.textContent?.trim()).toBe('Failed');
    });

    it('forwards file, insertUrl and close', async () => {
        const { element, emitted } = await mountComponent(InlineImageUploadPortal, {
            target: target(),
            config: normalizeEditorConfig(),
            state: idle,
            error: '',
        });
        const input = element.querySelector('input[type="file"]') as HTMLInputElement;
        const file = new File(['x'], 'a.png', { type: 'image/png' });
        Object.defineProperty(input, 'files', { value: [file] });
        input.dispatchEvent(new Event('change'));
        byLabel(element, 'Upload from URL')?.click();
        await nextTick();
        const url = element.querySelector(
            '.erag-inline-image-upload__url-input',
        ) as HTMLInputElement;
        url.value = 'https://cdn.test/b.png';
        url.dispatchEvent(new Event('input'));
        element.querySelector('form')?.dispatchEvent(new Event('submit', { cancelable: true }));
        byLabel(element, 'Cancel image upload')?.click();
        expect(emitted.file).toEqual([[file]]);
        expect(emitted.insertUrl).toEqual([['https://cdn.test/b.png']]);
        expect(emitted.close).toHaveLength(1);
    });
});
