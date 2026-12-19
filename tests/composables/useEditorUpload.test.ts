import { afterEach, describe, expect, it, vi } from 'vitest';
import { computed, defineComponent, h } from 'vue';
import { useEditorUpload } from '../../src/composables/useEditorUpload';
import { normalizeEditorConfig } from '../../src/utils/config';
import type { EditorInit, ImageBlobInfo } from '../../src/types';
import { mountComponent } from '../helpers/component';

type Upload = ReturnType<typeof useEditorUpload>;

async function setup(init: EditorInit) {
    let api: Upload | undefined;
    const host = await mountComponent(
        defineComponent({
            setup() {
                api = useEditorUpload(computed(() => normalizeEditorConfig(init)));
                return () => h('div');
            },
        }),
    );
    return { upload: api as Upload, host };
}

function image(name = 'photo.png', type = 'image/png', size = 3): File {
    return new File(['x'.repeat(size)], name, { type });
}

function deferred<T>() {
    let resolve!: (value: T) => void;
    let reject!: (reason: unknown) => void;
    const promise = new Promise<T>((done, fail) => {
        resolve = done;
        reject = fail;
    });
    return { promise, resolve, reject };
}

async function flush(): Promise<void> {
    for (let i = 0; i < 5; i += 1) await new Promise((resolve) => setTimeout(resolve, 0));
}

afterEach(() => {
    vi.unstubAllGlobals();
});

describe('useEditorUpload', () => {
    it('rejects files that are not an accepted image type', async () => {
        const handler = vi.fn();
        const { upload } = await setup({ imagesUploadHandler: handler });

        await expect(upload.upload(image('logo.svg', 'image/svg+xml'))).rejects.toThrow(
            'Invalid image type.',
        );
        expect(handler).not.toHaveBeenCalled();
        expect(upload.state.loading).toBe(false);
    });

    it('rejects files larger than the size limit', async () => {
        const handler = vi.fn();
        const { upload } = await setup({
            imagesUploadHandler: handler,
            maxImageSize: 2 * 1024 * 1024,
        });

        await expect(
            upload.upload(image('big.png', 'image/png', 2 * 1024 * 1024 + 1)),
        ).rejects.toThrow('Image exceeds the 2 MB limit.');
        expect(handler).not.toHaveBeenCalled();
    });

    it('validates on its own without uploading', async () => {
        const { upload } = await setup({});

        expect(() => upload.validate(image())).not.toThrow();
        expect(() => upload.validate(image('a.bmp', 'image/bmp'))).toThrow('Invalid image type.');
    });

    it('passes the file details to the upload handler and returns its URL', async () => {
        let received: ImageBlobInfo | undefined;
        const { upload } = await setup({
            imagesUploadHandler: async (info) => {
                received = info;
                return 'https://cdn.example.test/photo.png';
            },
        });
        const file = new File(['abc'], 'holiday.photo.png', { type: 'image/png' });

        await expect(upload.upload(file)).resolves.toBe('https://cdn.example.test/photo.png');

        expect(received?.filename()).toBe('holiday.photo.png');
        expect(received?.name()).toBe('holiday.photo');
        expect(received?.blob()).toBe(file);
        expect(received?.base64()).toBe('YWJj');
        expect(received?.blobUri()).toMatch(/^blob:/);
        expect(received?.id()).toBeTruthy();
        expect(upload.state.progress).toBe(100);
        expect(upload.state.loading).toBe(false);
        expect(upload.state.error).toBe('');
    });

    it('shows loading, a preview and the reported progress while uploading', async () => {
        const pending = deferred<string>();
        let report: ((value: number) => void) | undefined;
        const { upload } = await setup({
            imagesUploadHandler: (_info, progress) => {
                report = progress;
                return pending.promise;
            },
        });

        const result = upload.upload(image());
        await flush();
        expect(upload.state.loading).toBe(true);
        expect(upload.state.previewUrl).toMatch(/^blob:/);
        expect(upload.state.progress).toBe(0);

        report?.(40);
        expect(upload.state.progress).toBe(40);
        report?.(150);
        expect(upload.state.progress).toBe(100);
        report?.(-5);
        expect(upload.state.progress).toBe(0);

        pending.resolve('https://example.test/a.png');
        await result;
        expect(upload.state.loading).toBe(false);
        expect(upload.state.progress).toBe(100);
    });

    it('stores the handler error and rethrows it', async () => {
        const { upload } = await setup({
            imagesUploadHandler: () => Promise.reject(new Error('Server is down')),
        });

        await expect(upload.upload(image())).rejects.toThrow('Server is down');

        expect(upload.state.error).toBe('Server is down');
        expect(upload.state.loading).toBe(false);
    });

    it('uses a generic message for a failure that is not an Error', async () => {
        const { upload } = await setup({
            imagesUploadHandler: () => Promise.reject('nope'),
        });

        await expect(upload.upload(image())).rejects.toBe('nope');

        expect(upload.state.error).toBe('Image upload failed.');
    });

    it('clears an earlier error when a new upload starts', async () => {
        const handler = vi
            .fn()
            .mockRejectedValueOnce(new Error('first failed'))
            .mockResolvedValueOnce('https://example.test/ok.png');
        const { upload } = await setup({ imagesUploadHandler: handler });
        await upload.upload(image()).catch(() => undefined);
        expect(upload.state.error).toBe('first failed');

        await upload.upload(image());

        expect(upload.state.error).toBe('');
    });

    it('fails when neither a handler nor an upload URL is configured', async () => {
        const { upload } = await setup({});

        await expect(upload.upload(image())).rejects.toThrow(
            'No image upload handler or URL was configured.',
        );
        expect(upload.state.error).toBe('No image upload handler or URL was configured.');
    });

    it('posts the file to the upload URL and reads the URL from the response', async () => {
        const fetchMock = vi.fn(async () =>
            Response.json({ url: 'https://cdn.example.test/x.png' }),
        );
        vi.stubGlobal('fetch', fetchMock);
        const { upload } = await setup({
            imagesUploadUrl: '/upload',
            uploadFieldName: 'image',
            uploadHeaders: { 'X-Token': 'abc' },
            uploadCredentials: 'include',
        });
        const file = image('pic.png');

        await expect(upload.upload(file)).resolves.toBe('https://cdn.example.test/x.png');

        const [url, request] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
        expect(url).toBe('/upload');
        expect(request.method).toBe('POST');
        expect(request.headers).toEqual({ 'X-Token': 'abc' });
        expect(request.credentials).toBe('include');
        expect((request.body as FormData).get('image')).toBeInstanceOf(File);
        expect(request.signal).toBeInstanceOf(AbortSignal);
    });

    it('reports the status of a failed upload request', async () => {
        vi.stubGlobal(
            'fetch',
            vi.fn(async () => new Response('', { status: 500 })),
        );
        const { upload } = await setup({ imagesUploadUrl: '/upload' });

        await expect(upload.upload(image())).rejects.toThrow('Image upload failed (500).');
    });

    it('resolves the URL with a custom resolver', async () => {
        vi.stubGlobal(
            'fetch',
            vi.fn(async () => Response.json({ data: { path: '/img/1.png' } })),
        );
        const { upload } = await setup({
            imagesUploadUrl: '/upload',
            resolveUploadedImageUrl: (response) =>
                (response as { data: { path: string } }).data.path,
        });

        await expect(upload.upload(image())).resolves.toBe('/img/1.png');
    });

    it('fails when the response has no URL', async () => {
        vi.stubGlobal(
            'fetch',
            vi.fn(async () => Response.json({ ok: true })),
        );
        const { upload } = await setup({ imagesUploadUrl: '/upload' });

        await expect(upload.upload(image())).rejects.toThrow(
            'The upload response did not contain a URL. Configure resolveUploadedImageUrl.',
        );
    });

    it('aborts the request and clears the preview on cancel', async () => {
        let signal: AbortSignal | undefined;
        vi.stubGlobal(
            'fetch',
            vi.fn((_url: string, init: RequestInit) => {
                signal = init.signal ?? undefined;
                return new Promise<Response>(() => undefined);
            }),
        );
        const { upload } = await setup({ imagesUploadUrl: '/upload' });
        void upload.upload(image()).catch(() => undefined);
        await flush();
        expect(upload.state.previewUrl).not.toBe('');

        upload.cancel();

        expect(signal?.aborted).toBe(true);
        expect(upload.state.previewUrl).toBe('');
    });

    it('aborts a running upload when the host unmounts', async () => {
        let signal: AbortSignal | undefined;
        vi.stubGlobal(
            'fetch',
            vi.fn((_url: string, init: RequestInit) => {
                signal = init.signal ?? undefined;
                return new Promise<Response>(() => undefined);
            }),
        );
        const { upload, host } = await setup({ imagesUploadUrl: '/upload' });
        void upload.upload(image()).catch(() => undefined);
        await flush();

        host.unmount();

        expect(signal?.aborted).toBe(true);
    });
});
