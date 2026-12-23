import { afterEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, h, shallowRef } from 'vue';
import { useFullscreen } from '../../src/composables/useFullscreen';
import { mountComponent } from '../helpers/component';

type Fullscreen = ReturnType<typeof useFullscreen>;

let fullscreenElement: Element | null = null;

function stubDocument(): ReturnType<typeof vi.fn> {
    fullscreenElement = null;
    Object.defineProperty(document, 'fullscreenElement', {
        configurable: true,
        get: () => fullscreenElement,
    });
    const exitFullscreen = vi.fn(async () => {
        fullscreenElement = null;
    });
    Object.defineProperty(document, 'exitFullscreen', {
        configurable: true,
        value: exitFullscreen,
    });
    return exitFullscreen;
}

async function setup(requestFullscreen?: () => Promise<void>) {
    const element = document.createElement('div');
    document.body.append(element);
    if (requestFullscreen) element.requestFullscreen = requestFullscreen;
    const root = shallowRef<HTMLElement | null>(element);
    let api: Fullscreen | undefined;
    const host = await mountComponent(
        defineComponent({
            setup() {
                api = useFullscreen(root);
                return () => h('div');
            },
        }),
    );
    return { fullscreen: api as Fullscreen, element, root, host };
}

afterEach(() => {
    Reflect.deleteProperty(document, 'fullscreenElement');
    Reflect.deleteProperty(document, 'exitFullscreen');
    document.querySelectorAll('.erag-editor--fullscreen').forEach((element) => element.remove());
});

describe('useFullscreen', () => {
    it('enters native fullscreen and leaves it on the next toggle', async () => {
        const exitFullscreen = stubDocument();
        const requestFullscreen = vi.fn(async function (this: Element) {
            fullscreenElement = this;
        });
        const { fullscreen } = await setup(requestFullscreen);

        await fullscreen.toggle();
        expect(requestFullscreen).toHaveBeenCalledTimes(1);
        expect(fullscreen.active.value).toBe(true);

        await fullscreen.toggle();
        expect(exitFullscreen).toHaveBeenCalledTimes(1);
        expect(fullscreen.active.value).toBe(false);
    });

    it('falls back to a fullscreen class when the browser refuses', async () => {
        stubDocument();
        const { fullscreen, element } = await setup(() => Promise.reject(new Error('denied')));

        await fullscreen.toggle();
        expect(element.classList.contains('erag-editor--fullscreen')).toBe(true);
        expect(fullscreen.active.value).toBe(true);

        await fullscreen.toggle();
        expect(element.classList.contains('erag-editor--fullscreen')).toBe(false);
        expect(fullscreen.active.value).toBe(false);
    });

    it('follows fullscreen changes made outside the editor', async () => {
        stubDocument();
        const { fullscreen, element } = await setup();

        fullscreenElement = element;
        document.dispatchEvent(new Event('fullscreenchange'));
        expect(fullscreen.active.value).toBe(true);

        fullscreenElement = null;
        document.dispatchEvent(new Event('fullscreenchange'));
        expect(fullscreen.active.value).toBe(false);
    });

    it('stays active on a fullscreenchange while the class fallback is on', async () => {
        stubDocument();
        const { fullscreen, element } = await setup();
        element.classList.add('erag-editor--fullscreen');

        document.dispatchEvent(new Event('fullscreenchange'));

        expect(fullscreen.active.value).toBe(true);
    });

    it('does nothing without an element', async () => {
        stubDocument();
        const requestFullscreen = vi.fn(async () => undefined);
        const { fullscreen, root } = await setup(requestFullscreen);
        root.value = null;

        await fullscreen.toggle();

        expect(requestFullscreen).not.toHaveBeenCalled();
        expect(fullscreen.active.value).toBe(false);
    });

    it('stops following fullscreen changes once unmounted', async () => {
        stubDocument();
        const { fullscreen, element, host } = await setup();
        host.unmount();

        fullscreenElement = element;
        document.dispatchEvent(new Event('fullscreenchange'));

        expect(fullscreen.active.value).toBe(false);
    });
});
