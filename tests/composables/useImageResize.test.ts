import { describe, expect, it, vi } from 'vitest';
import { computed, defineComponent, h, nextTick, shallowRef } from 'vue';
import { useImageResize } from '../../src/composables/useImageResize';
import type { ImageResizeHandle } from '../../src/types';
import { mountComponent } from '../helpers/component';
import { mount } from '../helpers/editor';

type ImageResize = ReturnType<typeof useImageResize>;

/** happy-dom has no layout, so the image reports its size from its inline style or attributes. */
function stubImageRect(image: HTMLImageElement, left = 50, top = 40): void {
    image.getBoundingClientRect = () => {
        const width = Number.parseFloat(image.style.width) || Number(image.getAttribute('width'));
        const height =
            Number.parseFloat(image.style.height) || Number(image.getAttribute('height'));
        return new DOMRect(left, top, width, height);
    };
}

async function setup(
    html = '<p><img src="https://example.test/a.png" alt="A" width="200" height="100"></p>',
) {
    const root = mount(html);
    root.getBoundingClientRect = () => new DOMRect(0, 0, 1000, 800);
    const container = document.createElement('div');
    container.getBoundingClientRect = () => new DOMRect(10, 20, 1000, 800);
    document.body.append(container);
    const image = root.querySelector('img') as HTMLImageElement;
    stubImageRect(image);
    const locked = shallowRef(false);
    const changed = vi.fn();
    const removed = vi.fn();
    let api: ImageResize | undefined;
    const host = await mountComponent(
        defineComponent({
            setup() {
                api = useImageResize(
                    shallowRef(root),
                    shallowRef(container),
                    computed(() => locked.value),
                    changed,
                    removed,
                );
                return () => h('div');
            },
        }),
    );
    return { resize: api as ImageResize, root, image, locked, changed, removed, host };
}

function nextFrame(): Promise<void> {
    return new Promise((resolve) => requestAnimationFrame(() => resolve()));
}

function clickOn(target: EventTarget): MouseEvent {
    return { target } as unknown as MouseEvent;
}

function pointer(type: string, clientX: number, clientY: number): PointerEvent {
    return new PointerEvent(type, { clientX, clientY, cancelable: true });
}

function drag(resize: ImageResize, handle: ImageResizeHandle, dx: number, dy: number): void {
    resize.resizeStart(pointer('pointerdown', 300, 300), handle);
    window.dispatchEvent(pointer('pointermove', 300 + dx, 300 + dy));
}

describe('useImageResize', () => {
    it('draws a box around the clicked image, relative to the container', async () => {
        const { resize, image } = await setup();

        resize.selectFromEvent(clickOn(image));
        await nextFrame();

        expect(resize.box.value).toEqual({ top: 20, left: 40, width: 200, height: 100 });
    });

    it('clears the box when something else is clicked', async () => {
        const { resize, image, root } = await setup();
        resize.selectFromEvent(clickOn(image));
        await nextFrame();

        resize.selectFromEvent(clickOn(root));

        expect(resize.box.value).toBeNull();
    });

    it('ignores images outside the editor', async () => {
        const { resize } = await setup();
        const outside = document.createElement('img');
        document.body.append(outside);

        resize.selectFromEvent(clickOn(outside));
        await nextFrame();

        expect(resize.box.value).toBeNull();
        outside.remove();
    });

    it('does not select images while locked', async () => {
        const { resize, image, locked } = await setup();
        locked.value = true;

        resize.selectFromEvent(clickOn(image));
        await nextFrame();

        expect(resize.box.value).toBeNull();
    });

    it('reads the current alignment of the selected image', async () => {
        const { resize, image } = await setup();
        expect(resize.activeCommands.value.alignleft).toBe(false);

        resize.selectFromEvent(clickOn(image));
        expect(resize.activeCommands.value.alignleft).toBe(true);

        image.style.marginLeft = 'auto';
        image.style.marginRight = 'auto';
        resize.selectFromEvent(clickOn(image));
        expect(resize.activeCommands.value.aligncenter).toBe(true);

        image.style.marginRight = '0';
        resize.selectFromEvent(clickOn(image));
        expect(resize.activeCommands.value.alignright).toBe(true);
        expect(resize.activeCommands.value.alignjustify).toBe(false);
    });

    it('aligns the selected image', async () => {
        const { resize, image, changed } = await setup();
        resize.selectFromEvent(clickOn(image));

        expect(resize.executeCommand('aligncenter')).toBe(true);
        expect(image.style.display).toBe('block');
        expect(image.style.marginLeft).toBe('auto');
        expect(image.style.marginRight).toBe('auto');
        expect(resize.activeCommands.value.aligncenter).toBe(true);

        resize.executeCommand('alignright');
        expect(image.style.marginLeft).toBe('auto');
        expect(image.style.marginRight).toMatch(/^0(px)?$/);

        resize.executeCommand('alignleft');
        expect(image.style.marginLeft).toMatch(/^0(px)?$/);
        expect(image.style.marginRight).toBe('auto');
        expect(changed).toHaveBeenCalledTimes(3);
    });

    it('leaves other commands and an empty selection to the editor', async () => {
        const { resize, image } = await setup();
        expect(resize.executeCommand('aligncenter')).toBe(false);

        resize.selectFromEvent(clickOn(image));

        expect(resize.executeCommand('alignjustify')).toBe(false);
        expect(resize.executeCommand('bold')).toBe(false);
    });

    it('resizes from a corner along the diagonal, keeping the aspect ratio', async () => {
        const { resize, image } = await setup();
        resize.selectFromEvent(clickOn(image));

        drag(resize, 'south-east', 100, 50);

        expect(image.style.width).toBe('300px');
        expect(image.style.height).toBe('150px');
    });

    it('projects a purely horizontal drag onto the diagonal', async () => {
        const { resize, image } = await setup();
        resize.selectFromEvent(clickOn(image));

        drag(resize, 'south-east', 100, 0);

        expect(image.style.width).toBe('280px');
        expect(image.style.height).toBe('140px');
    });

    it('grows when a west or north handle is dragged outward', async () => {
        const { resize, image } = await setup();
        resize.selectFromEvent(clickOn(image));

        drag(resize, 'north-west', -100, -50);

        expect(image.style.width).toBe('300px');
    });

    it('keeps the image at least 120px wide and 80px high', async () => {
        const { resize, image } = await setup();
        resize.selectFromEvent(clickOn(image));

        drag(resize, 'south-east', -1000, -1000);

        expect(image.style.width).toBe('160px');
        expect(image.style.height).toBe('80px');
    });

    it('keeps the image inside the editor width', async () => {
        const { resize, image } = await setup();
        resize.selectFromEvent(clickOn(image));

        drag(resize, 'south-east', 5000, 0);

        expect(image.style.width).toBe('950px');
    });

    it('stores the final size as attributes when the drag ends', async () => {
        const { resize, image, changed } = await setup();
        resize.selectFromEvent(clickOn(image));
        drag(resize, 'south-east', 100, 50);

        window.dispatchEvent(pointer('pointerup', 400, 350));
        window.dispatchEvent(pointer('pointermove', 900, 900));

        expect(image.getAttribute('width')).toBe('300');
        expect(image.getAttribute('height')).toBe('150');
        expect(image.hasAttribute('style')).toBe(false);
        expect(changed).toHaveBeenCalledTimes(1);
    });

    it('keeps other inline styles after resizing', async () => {
        const { resize, image } = await setup();
        image.style.marginLeft = 'auto';
        resize.selectFromEvent(clickOn(image));
        drag(resize, 'south-east', 10, 0);

        window.dispatchEvent(pointer('pointerup', 0, 0));

        expect(image.style.marginLeft).toBe('auto');
        expect(image.style.width).toBe('');
    });

    it('does not resize while locked or without a selected image', async () => {
        const { resize, image, locked } = await setup();
        const start = pointer('pointerdown', 0, 0);
        resize.resizeStart(start, 'south-east');
        expect(start.defaultPrevented).toBe(false);

        resize.selectFromEvent(clickOn(image));
        locked.value = true;
        drag(resize, 'south-east', 100, 0);

        expect(image.style.width).toBe('');
    });

    it('deletes the selected image after the delete handler succeeds', async () => {
        const handler = vi.fn(async () => undefined);
        const { resize, image, root, changed, removed } = await setup();
        resize.selectFromEvent(clickOn(image));

        await expect(resize.deleteSelected(handler)).resolves.toBe(true);

        const info = { src: 'https://example.test/a.png', alt: 'A', width: 200, height: 100 };
        expect(handler).toHaveBeenCalledWith(info);
        expect(root.querySelector('img')).toBeNull();
        expect(removed).toHaveBeenCalledWith(info);
        expect(changed).toHaveBeenCalledTimes(1);
        expect(resize.box.value).toBeNull();
    });

    it('deletes without a handler', async () => {
        const { resize, image, root } = await setup();
        resize.selectFromEvent(clickOn(image));

        await expect(resize.deleteSelected()).resolves.toBe(true);

        expect(root.querySelector('img')).toBeNull();
    });

    it('keeps the image and shows an error when the delete handler fails', async () => {
        const { resize, image, root, removed } = await setup();
        resize.selectFromEvent(clickOn(image));

        await expect(resize.deleteSelected(() => Promise.reject(new Error('x')))).resolves.toBe(
            false,
        );

        expect(root.querySelector('img')).toBe(image);
        expect(resize.deleteError.value).toBe('Unable to delete image from server');
        expect(resize.deleting.value).toBe(false);
        expect(removed).not.toHaveBeenCalled();
    });

    it('blocks other actions while a delete is running', async () => {
        let finish: () => void = () => undefined;
        const { resize, image } = await setup();
        resize.selectFromEvent(clickOn(image));

        const result = resize.deleteSelected(
            () =>
                new Promise<void>((resolve) => {
                    finish = resolve;
                }),
        );
        expect(resize.deleting.value).toBe(true);
        expect(resize.executeCommand('aligncenter')).toBe(false);
        await expect(resize.deleteSelected()).resolves.toBe(false);

        finish();
        await expect(result).resolves.toBe(true);
        expect(resize.deleting.value).toBe(false);
    });

    it('does not delete while locked or with nothing selected', async () => {
        const { resize, image, root, locked } = await setup();
        await expect(resize.deleteSelected()).resolves.toBe(false);

        resize.selectFromEvent(clickOn(image));
        locked.value = true;
        await nextTick();

        await expect(resize.deleteSelected()).resolves.toBe(false);
        expect(root.querySelector('img')).toBe(image);
    });

    it('clears the selection when the editor becomes locked', async () => {
        const { resize, image, locked } = await setup();
        resize.selectFromEvent(clickOn(image));
        await nextFrame();

        locked.value = true;
        await nextTick();

        expect(resize.box.value).toBeNull();
        expect(resize.activeCommands.value.alignleft).toBe(false);
    });

    it('clears the box when the image has left the document', async () => {
        const { resize, image } = await setup();
        resize.selectFromEvent(clickOn(image));
        await nextFrame();

        image.remove();
        resize.refresh();
        await nextFrame();

        expect(resize.box.value).toBeNull();
    });
});
