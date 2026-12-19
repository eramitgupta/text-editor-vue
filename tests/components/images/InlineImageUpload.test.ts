import { describe, expect, it } from 'vitest';
import { nextTick } from 'vue';
import InlineImageUpload from '../../../src/components/images/InlineImageUpload.vue';
import { mountComponent } from '../../helpers/component';

function base(props: Record<string, unknown> = {}): Record<string, unknown> {
    return {
        acceptedFormats: ['image/png', 'image/jpeg'],
        filePicker: true,
        urlInput: true,
        loading: false,
        progress: 0,
        error: '',
        ...props,
    };
}

function byLabel(element: HTMLElement, label: string): HTMLButtonElement | null {
    return element.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`);
}

function fileInput(element: HTMLElement): HTMLInputElement {
    return element.querySelector('input[type="file"]') as HTMLInputElement;
}

function pickFile(element: HTMLElement, file: File): void {
    Object.defineProperty(fileInput(element), 'files', { value: [file], configurable: true });
    fileInput(element).dispatchEvent(new Event('change'));
}

async function openUrl(element: HTMLElement): Promise<HTMLInputElement> {
    byLabel(element, 'Upload from URL')?.click();
    await nextTick();
    await nextTick();
    return element.querySelector('.erag-inline-image-upload__url-input') as HTMLInputElement;
}

describe('InlineImageUpload', () => {
    it('shows a drop zone and accepts the configured formats', async () => {
        const { element } = await mountComponent(InlineImageUpload, base());
        expect(element.querySelector('[role="group"]')?.getAttribute('aria-label')).toBe(
            'Insert image',
        );
        expect(element.querySelector('.erag-inline-image-upload__title')?.textContent?.trim()).toBe(
            'Drop files here',
        );
        expect(fileInput(element).accept).toBe('image/png,image/jpeg');
    });

    it('opens the file picker from the drop zone and the upload button', async () => {
        const { element } = await mountComponent(InlineImageUpload, base());
        let clicks = 0;
        fileInput(element).addEventListener('click', () => {
            clicks += 1;
        });
        (element.querySelector('.erag-inline-image-upload__dropzone') as HTMLButtonElement).click();
        byLabel(element, 'Upload from device')?.click();
        expect(clicks).toBe(2);
    });

    it('emits the picked file', async () => {
        const { element, emitted } = await mountComponent(InlineImageUpload, base());
        const file = new File(['x'], 'a.png', { type: 'image/png' });
        pickFile(element, file);
        expect(emitted.file).toEqual([[file]]);
    });

    it('emits a dropped file and tracks the drag state', async () => {
        const { element, emitted } = await mountComponent(InlineImageUpload, base());
        const group = element.querySelector('.erag-inline-image-upload') as HTMLElement;
        group.dispatchEvent(new Event('dragenter', { cancelable: true }));
        await nextTick();
        expect(group.classList.contains('erag-is-dragging')).toBe(true);
        group.dispatchEvent(new Event('dragleave', { cancelable: true }));
        await nextTick();
        expect(group.classList.contains('erag-is-dragging')).toBe(false);
        const file = new File(['x'], 'b.png', { type: 'image/png' });
        const drop = Object.assign(new Event('drop', { cancelable: true }), {
            dataTransfer: { files: [file] },
        });
        group.dispatchEvent(drop);
        expect(emitted.file).toEqual([[file]]);
    });

    it('hides file upload when the file picker is off', async () => {
        const { element, emitted } = await mountComponent(
            InlineImageUpload,
            base({ filePicker: false }),
        );
        expect(byLabel(element, 'Upload from device')).toBeNull();
        expect(
            (element.querySelector('.erag-inline-image-upload__dropzone') as HTMLButtonElement)
                .disabled,
        ).toBe(true);
        const drop = Object.assign(new Event('drop', { cancelable: true }), {
            dataTransfer: { files: [new File(['x'], 'c.png')] },
        });
        element.querySelector('.erag-inline-image-upload')?.dispatchEvent(drop);
        expect(emitted.file).toBeUndefined();
    });

    it('switches to a focused URL form and inserts the URL', async () => {
        const { element, emitted } = await mountComponent(InlineImageUpload, base());
        const input = await openUrl(element);
        expect(byLabel(element, 'Upload from URL')?.classList.contains('erag-is-active')).toBe(
            true,
        );
        expect(document.activeElement).toBe(input);
        const insert = element.querySelector(
            '.erag-inline-image-upload__insert',
        ) as HTMLButtonElement;
        expect(insert.disabled).toBe(true);
        input.value = 'https://cdn.test/a.png';
        input.dispatchEvent(new Event('input'));
        await nextTick();
        expect(insert.disabled).toBe(false);
        element.querySelector('form')?.dispatchEvent(new Event('submit', { cancelable: true }));
        expect(emitted.insertUrl).toEqual([['https://cdn.test/a.png']]);
    });

    it('ignores a blank URL', async () => {
        const { element, emitted } = await mountComponent(InlineImageUpload, base());
        const input = await openUrl(element);
        input.value = '   ';
        input.dispatchEvent(new Event('input'));
        await nextTick();
        element.querySelector('form')?.dispatchEvent(new Event('submit', { cancelable: true }));
        expect(emitted.insertUrl).toBeUndefined();
    });

    it('toggles back from the URL form', async () => {
        const { element } = await mountComponent(InlineImageUpload, base());
        await openUrl(element);
        byLabel(element, 'Upload from URL')?.click();
        await nextTick();
        expect(element.querySelector('form')).toBeNull();
        expect(element.querySelector('.erag-inline-image-upload__dropzone')).not.toBeNull();
    });

    it('hides the URL option when URL input is off', async () => {
        const { element } = await mountComponent(InlineImageUpload, base({ urlInput: false }));
        expect(byLabel(element, 'Upload from URL')).toBeNull();
    });

    it('shows upload progress and blocks new uploads while loading', async () => {
        const { element, emitted } = await mountComponent(
            InlineImageUpload,
            base({ loading: true, progress: 42.4 }),
        );
        expect(element.querySelector('.erag-inline-image-upload__title')?.textContent?.trim()).toBe(
            'Uploading image…',
        );
        expect(
            element.querySelector('.erag-inline-image-upload__progress-label')?.textContent?.trim(),
        ).toBe('42%');
        expect(element.querySelector('progress')).not.toBeNull();
        expect(byLabel(element, 'Upload from device')?.disabled).toBe(true);
        expect(byLabel(element, 'Upload from URL')?.disabled).toBe(true);
        pickFile(element, new File(['x'], 'd.png'));
        expect(emitted.file).toBeUndefined();
    });

    it('shows an error', async () => {
        const { element } = await mountComponent(InlineImageUpload, base({ error: 'Too big' }));
        expect(element.querySelector('[role="alert"]')?.textContent?.trim()).toBe('Too big');
        expect(
            element
                .querySelector('.erag-inline-image-upload')
                ?.classList.contains('erag-has-error'),
        ).toBe(true);
    });

    it('closes from the cancel button and on Escape', async () => {
        const { element, emitted } = await mountComponent(InlineImageUpload, base());
        byLabel(element, 'Cancel image upload')?.click();
        const escape = new KeyboardEvent('keydown', { key: 'Escape', cancelable: true });
        window.dispatchEvent(escape);
        expect(escape.defaultPrevented).toBe(true);
        expect(emitted.close).toHaveLength(2);
    });

    it('stops listening for Escape once unmounted', async () => {
        const { emitted, unmount } = await mountComponent(InlineImageUpload, base());
        unmount();
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
        expect(emitted.close).toBeUndefined();
    });
});
