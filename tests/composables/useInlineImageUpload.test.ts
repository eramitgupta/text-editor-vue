import { describe, expect, it, vi } from 'vitest';
import { computed, defineComponent, h, nextTick, shallowRef } from 'vue';
import { useInlineImageUpload } from '../../src/composables/useInlineImageUpload';
import { normalizeEditorConfig } from '../../src/utils/config';
import type { EditorInit } from '../../src/types';
import { mountComponent } from '../helpers/component';
import { mount } from '../helpers/editor';

type InlineUpload = ReturnType<typeof useInlineImageUpload>;

async function setup(init: EditorInit = {}, html = '<p>ab|cd</p>') {
    const root = mount(html);
    const locked = shallowRef(false);
    const onChange = vi.fn();
    let api: InlineUpload | undefined;
    const host = await mountComponent(
        defineComponent({
            setup() {
                api = useInlineImageUpload(
                    shallowRef(root),
                    computed(() => normalizeEditorConfig(init)),
                    computed(() => locked.value),
                    onChange,
                );
                return () => h('div');
            },
        }),
    );
    return { upload: api as InlineUpload, root, locked, onChange, host };
}

function image(name = 'pic.png', type = 'image/png'): File {
    return new File(['abc'], name, { type });
}

function placeholder(root: HTMLElement): HTMLElement | null {
    return root.querySelector('.erag-inline-image-upload-anchor');
}

describe('useInlineImageUpload', () => {
    it('opens a transient placeholder at the caret', async () => {
        const { upload, root } = await setup();

        await upload.open();

        const anchor = placeholder(root);
        expect(upload.isOpen.value).toBe(true);
        expect(upload.target.value).toBe(anchor);
        expect(anchor?.dataset.eragTransient).toBe('true');
        expect(anchor?.getAttribute('contenteditable')).toBe('false');
        expect(root.querySelector('p')?.childNodes[1]).toBe(anchor);
        const selection = document.getSelection();
        expect(selection?.anchorNode).toBe(root.querySelector('p'));
        expect(selection?.anchorOffset).toBe(2);
    });

    it('replaces selected text with the placeholder', async () => {
        const { upload, root } = await setup({}, '<p>a[bc]d</p>');

        await upload.open();

        expect(root.textContent).toBe('ad');
        expect(placeholder(root)).not.toBeNull();
    });

    it('opens at the end of the editor when the caret is elsewhere', async () => {
        const { upload, root } = await setup({}, '<p>text</p>');
        document.getSelection()?.removeAllRanges();

        await upload.open();

        expect(root.lastChild).toBe(placeholder(root));
    });

    it('does not open while locked', async () => {
        const { upload, root, locked } = await setup();
        locked.value = true;
        await nextTick();

        await upload.open();

        expect(upload.isOpen.value).toBe(false);
        expect(placeholder(root)).toBeNull();
    });

    it('keeps only one placeholder when opened twice', async () => {
        const { upload, root } = await setup();

        await upload.open();
        await upload.open();

        expect(root.querySelectorAll('.erag-inline-image-upload-anchor')).toHaveLength(1);
    });

    it('uploads a file and puts the image where the placeholder was', async () => {
        const handler = vi.fn(async () => 'https://cdn.example.test/pic.png');
        const { upload, root, onChange } = await setup({ imagesUploadHandler: handler });
        await upload.open();

        await upload.uploadFile(image());

        const img = root.querySelector('img');
        expect(img?.getAttribute('src')).toBe('https://cdn.example.test/pic.png');
        expect(img?.getAttribute('alt')).toBe('pic.png');
        expect(img?.getAttribute('width')).toBe('320');
        expect(root.querySelector('p')?.innerHTML).toBe(
            'ab<img src="https://cdn.example.test/pic.png" alt="pic.png" width="320">cd',
        );
        expect(placeholder(root)).toBeNull();
        expect(upload.isOpen.value).toBe(false);
        expect(onChange).toHaveBeenCalledTimes(1);
    });

    it('shows the upload error and keeps the placeholder', async () => {
        const { upload, root, onChange } = await setup({
            imagesUploadHandler: () => Promise.reject(new Error('Too busy')),
        });
        await upload.open();

        await upload.uploadFile(image());

        expect(upload.message.value).toBe('Too busy');
        expect(upload.isOpen.value).toBe(true);
        expect(placeholder(root)).not.toBeNull();
        expect(onChange).not.toHaveBeenCalled();
    });

    it('shows a validation error for an unsupported file', async () => {
        const handler = vi.fn();
        const { upload } = await setup({ imagesUploadHandler: handler });
        await upload.open();

        await upload.uploadFile(image('vector.svg', 'image/svg+xml'));

        expect(upload.message.value).toBe('Invalid image type.');
        expect(handler).not.toHaveBeenCalled();
    });

    it('ignores a file while closed', async () => {
        const handler = vi.fn();
        const { upload } = await setup({ imagesUploadHandler: handler });

        await upload.uploadFile(image());

        expect(handler).not.toHaveBeenCalled();
    });

    it('ignores a second file while one is uploading', async () => {
        let finish: (url: string) => void = () => undefined;
        const handler = vi.fn(
            () =>
                new Promise<string>((resolve) => {
                    finish = resolve;
                }),
        );
        const { upload } = await setup({ imagesUploadHandler: handler });
        await upload.open();
        const first = upload.uploadFile(image());
        await vi.waitFor(() => expect(handler).toHaveBeenCalled());

        await upload.uploadFile(image('second.png'));
        finish('https://example.test/1.png');
        await first;

        expect(handler).toHaveBeenCalledTimes(1);
    });

    it('drops the result of an upload that finishes after closing', async () => {
        let finish: (url: string) => void = () => undefined;
        const handler = vi.fn(
            () =>
                new Promise<string>((resolve) => {
                    finish = resolve;
                }),
        );
        const { upload, root, onChange } = await setup({ imagesUploadHandler: handler });
        await upload.open();
        const pending = upload.uploadFile(image());
        await vi.waitFor(() => expect(handler).toHaveBeenCalled());

        await upload.close();
        finish('https://example.test/late.png');
        await pending;

        expect(root.querySelector('img')).toBeNull();
        expect(onChange).not.toHaveBeenCalled();
    });

    it('inserts an image from a safe URL', async () => {
        const { upload, root, onChange } = await setup();
        await upload.open();

        await upload.insertUrl('  https://example.test/photo.jpg  ');

        expect(root.querySelector('img')?.getAttribute('src')).toBe(
            'https://example.test/photo.jpg',
        );
        expect(upload.isOpen.value).toBe(false);
        expect(onChange).toHaveBeenCalledTimes(1);
    });

    it('accepts a data image URL', async () => {
        const { upload, root } = await setup();
        await upload.open();

        await upload.insertUrl('data:image/png;base64,AAAA');

        expect(root.querySelector('img')?.getAttribute('src')).toBe('data:image/png;base64,AAAA');
    });

    it('refuses an unsafe URL', async () => {
        const { upload, root } = await setup();
        await upload.open();

        await upload.insertUrl('javascript:alert(1)');

        expect(upload.message.value).toBe('Enter a safe image URL.');
        expect(root.querySelector('img')).toBeNull();
        expect(upload.isOpen.value).toBe(true);
    });

    it('refuses a relative URL when relative URLs are off', async () => {
        const { upload } = await setup({ relativeUrls: false });
        await upload.open();

        await upload.insertUrl('/images/a.png');

        expect(upload.message.value).toBe('Enter a safe image URL.');
    });

    it('clears the error when a new URL is tried', async () => {
        const { upload } = await setup();
        await upload.open();
        await upload.insertUrl('javascript:x');

        await upload.insertUrl('https://example.test/a.png');

        expect(upload.message.value).toBe('');
    });

    it('removes the placeholder on close and puts the caret where it was', async () => {
        const { upload, root } = await setup();
        await upload.open();

        await upload.close();

        expect(placeholder(root)).toBeNull();
        expect(upload.isOpen.value).toBe(false);
        expect(root.innerHTML).toBe('<p>abcd</p>');
        const selection = document.getSelection();
        expect(selection?.anchorNode).toBe(root.querySelector('p'));
        expect(selection?.anchorOffset).toBe(1);
    });

    it('removes the placeholder right away on discard', async () => {
        const { upload, root } = await setup();
        await upload.open();

        upload.discard();

        expect(placeholder(root)).toBeNull();
        expect(upload.isOpen.value).toBe(false);
    });

    it('discards the placeholder when the editor becomes locked', async () => {
        const { upload, root, locked } = await setup();
        await upload.open();

        locked.value = true;
        await nextTick();

        expect(placeholder(root)).toBeNull();
    });

    it('discards the placeholder when unmounted', async () => {
        const { upload, root, host } = await setup();
        await upload.open();

        host.unmount();

        expect(placeholder(root)).toBeNull();
    });
});
