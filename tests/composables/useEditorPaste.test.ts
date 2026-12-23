import { describe, expect, it, vi } from 'vitest';
import { computed, defineComponent, h, shallowRef } from 'vue';
import { useEditor } from '../../src/composables/useEditor';
import { useEditorPaste } from '../../src/composables/useEditorPaste';
import { useEditorSelection } from '../../src/composables/useEditorSelection';
import { normalizeEditorConfig } from '../../src/utils/config';
import type { EditorInit } from '../../src/types';
import { mountComponent } from '../helpers/component';
import { caretAt, mount } from '../helpers/editor';

type Paste = ReturnType<typeof useEditorPaste>;

async function setup(init: EditorInit = {}, html = '<p>hello</p>') {
    const locked = shallowRef(false);
    const emitPaste = vi.fn();
    const emitUploadError = vi.fn();
    const onChange = vi.fn();
    const config = computed(() => normalizeEditorConfig(init));
    const editor = useEditor(config, html);
    const root = mount('');
    editor.connect(root);
    caretAt(root.querySelector('p')?.firstChild as Text, 5);
    let api: Paste | undefined;
    await mountComponent(
        defineComponent({
            setup() {
                api = useEditorPaste({
                    editor,
                    selection: useEditorSelection(editor.root),
                    config,
                    locked: computed(() => locked.value),
                    emitPaste,
                    emitUploadError,
                    onChange,
                });
                return () => h('div');
            },
        }),
    );
    return { paste: api as Paste, root, locked, emitPaste, emitUploadError, onChange };
}

function clipboard(data: { text?: string; html?: string; files?: File[] }) {
    const preventDefault = vi.fn();
    const event = {
        clipboardData: {
            files: data.files ?? [],
            getData: (type: string) =>
                type === 'text/html' ? (data.html ?? '') : (data.text ?? ''),
        },
        preventDefault,
    } as unknown as ClipboardEvent;
    return { event, preventDefault };
}

function image(name = 'shot.png', type = 'image/png', size = 3): File {
    return new File(['x'.repeat(size)], name, { type });
}

describe('useEditorPaste', () => {
    it('pastes plain text at the caret, escaped and with line breaks', async () => {
        const { paste, root, emitPaste, onChange } = await setup();
        const { event, preventDefault } = clipboard({ text: ' <b>a</b>\nb' });

        await paste.handlePaste(event);

        expect(preventDefault).toHaveBeenCalled();
        expect(emitPaste).toHaveBeenCalledWith(event);
        expect(root.innerHTML).toBe('<p>hello &lt;b&gt;a&lt;/b&gt;<br>b</p>');
        expect(onChange).toHaveBeenCalledTimes(1);
    });

    it('pastes HTML after sanitizing it', async () => {
        const { paste, root } = await setup();

        await paste.handlePaste(
            clipboard({ html: '<strong onclick="x()">bold</strong><script>bad()</script>' }).event,
        );

        expect(root.innerHTML).toBe('<p>hello<strong>bold</strong></p>');
    });

    it('blocks pasting while the editor is locked', async () => {
        const { paste, root, locked, emitPaste, onChange } = await setup();
        locked.value = true;
        const { event, preventDefault } = clipboard({ text: 'nope' });

        await paste.handlePaste(event);

        expect(preventDefault).toHaveBeenCalled();
        expect(emitPaste).toHaveBeenCalled();
        expect(root.innerHTML).toBe('<p>hello</p>');
        expect(onChange).not.toHaveBeenCalled();
    });

    it('uploads a pasted image and inserts it at the caret', async () => {
        const handler = vi.fn(async () => 'https://cdn.example.test/shot.png');
        const { paste, root, onChange, emitUploadError } = await setup({
            imagesUploadHandler: handler,
        });

        await paste.handlePaste(clipboard({ files: [image()] }).event);

        const img = root.querySelector('img');
        expect(handler).toHaveBeenCalledTimes(1);
        expect(img?.getAttribute('src')).toBe('https://cdn.example.test/shot.png');
        expect(img?.getAttribute('alt')).toBe('shot.png');
        expect(img?.getAttribute('width')).toBe('320');
        expect(onChange).toHaveBeenCalledTimes(1);
        expect(emitUploadError).not.toHaveBeenCalled();
        expect(paste.uploadError.value).toBe('');
    });

    it('shows and emits the error when a pasted image upload fails', async () => {
        const { paste, root, onChange, emitUploadError } = await setup({
            imagesUploadHandler: () => Promise.reject(new Error('Storage is full')),
        });
        const file = image();

        await paste.handlePaste(clipboard({ files: [file] }).event);

        expect(paste.uploadError.value).toBe('Storage is full');
        expect(emitUploadError).toHaveBeenCalledWith({ file, message: 'Storage is full' });
        expect(root.querySelector('img')).toBeNull();
        expect(onChange).not.toHaveBeenCalled();
    });

    it('uses a generic message when the upload fails without one', async () => {
        const { paste, emitUploadError } = await setup({
            imagesUploadHandler: () => Promise.reject(new Error('')),
        });

        await paste.handlePaste(clipboard({ files: [image()] }).event);

        expect(paste.uploadError.value).toBe('Image upload failed.');
        expect(emitUploadError).toHaveBeenCalledWith(
            expect.objectContaining({ message: 'Image upload failed.' }),
        );
    });

    it('shows an error for a pasted image that is too large', async () => {
        const handler = vi.fn();
        const { paste, emitUploadError } = await setup({
            imagesUploadHandler: handler,
            maxImageSize: 1024 * 1024,
        });
        const file = image('huge.png', 'image/png', 1024 * 1024 + 1);

        await paste.handlePaste(clipboard({ files: [file] }).event);

        expect(paste.uploadError.value).toBe('Image exceeds the 1 MB limit.');
        expect(emitUploadError).toHaveBeenCalledWith({
            file,
            message: 'Image exceeds the 1 MB limit.',
        });
        expect(handler).not.toHaveBeenCalled();
    });

    it('shows an error for a pasted SVG image', async () => {
        const handler = vi.fn();
        const { paste, root, emitUploadError } = await setup({ imagesUploadHandler: handler });

        await paste.handlePaste(clipboard({ files: [image('icon.svg', 'image/svg+xml')] }).event);

        expect(paste.uploadError.value).toBe('Invalid image type.');
        expect(emitUploadError).toHaveBeenCalledTimes(1);
        expect(handler).not.toHaveBeenCalled();
        expect(root.querySelector('img')).toBeNull();
    });

    it('clears the error on the next paste', async () => {
        const { paste } = await setup({
            imagesUploadHandler: () => Promise.reject(new Error('Failed')),
        });
        await paste.handlePaste(clipboard({ files: [image()] }).event);
        expect(paste.uploadError.value).toBe('Failed');

        await paste.handlePaste(clipboard({ text: 'text' }).event);

        expect(paste.uploadError.value).toBe('');
    });

    it('clears the error when dismissed', async () => {
        const { paste } = await setup({
            imagesUploadHandler: () => Promise.reject(new Error('Failed')),
        });
        await paste.handlePaste(clipboard({ files: [image()] }).event);

        paste.dismissUploadError();

        expect(paste.uploadError.value).toBe('');
    });

    it('ignores non-image files and pastes the text instead', async () => {
        const handler = vi.fn();
        const { paste, root } = await setup({ imagesUploadHandler: handler });

        await paste.handlePaste(
            clipboard({ files: [new File(['a'], 'a.txt', { type: 'text/plain' })], text: '!' })
                .event,
        );

        expect(handler).not.toHaveBeenCalled();
        expect(root.innerHTML).toBe('<p>hello!</p>');
    });

    it('pastes text instead of uploading when image pasting is off', async () => {
        const handler = vi.fn();
        const { paste, root } = await setup({ imagesUploadHandler: handler, pasteImages: false });

        await paste.handlePaste(clipboard({ files: [image()], text: '!' }).event);

        expect(handler).not.toHaveBeenCalled();
        expect(root.innerHTML).toBe('<p>hello!</p>');
    });

    it('pastes text instead of uploading when automatic uploads are off', async () => {
        const handler = vi.fn();
        const { paste, root } = await setup({
            imagesUploadHandler: handler,
            automaticUploads: false,
        });

        await paste.handlePaste(clipboard({ files: [image()], text: '!' }).event);

        expect(handler).not.toHaveBeenCalled();
        expect(root.innerHTML).toBe('<p>hello!</p>');
    });
});
