import { describe, expect, it, vi } from 'vitest';
import { computed, defineComponent, h, shallowRef } from 'vue';
import { useEditorResize } from '../../src/composables/useEditorResize';
import { normalizeEditorConfig } from '../../src/utils/config';
import type { EditorInit } from '../../src/types';
import { mountComponent } from '../helpers/component';

type Resize = ReturnType<typeof useEditorResize>;

async function setup(init: EditorInit = {}, startHeight = 300) {
    const shell = document.createElement('div');
    shell.getBoundingClientRect = () => new DOMRect(0, 0, 600, startHeight);
    document.body.append(shell);
    const locked = shallowRef(false);
    const resized = vi.fn();
    let api: Resize | undefined;
    const host = await mountComponent(
        defineComponent({
            setup() {
                api = useEditorResize(
                    shallowRef(shell),
                    computed(() => normalizeEditorConfig(init)),
                    computed(() => locked.value),
                    resized,
                );
                return () => h('div');
            },
        }),
    );
    return { resize: api as Resize, host, shell, locked, resized };
}

function pointer(type: string, clientY: number): PointerEvent {
    return new PointerEvent(type, { clientY, cancelable: true });
}

describe('useEditorResize', () => {
    it('grows and shrinks the editor with the dragged distance', async () => {
        const { resize, resized } = await setup();
        const start = pointer('pointerdown', 100);

        resize.start(start);
        window.dispatchEvent(pointer('pointermove', 150));
        expect(resize.currentHeight.value).toBe(350);
        window.dispatchEvent(pointer('pointermove', 60));
        expect(resize.currentHeight.value).toBe(260);

        expect(start.defaultPrevented).toBe(true);
        expect(resized.mock.calls).toEqual([[350], [260]]);
    });

    it('does not go below the minimum height', async () => {
        const { resize } = await setup({ minHeight: 200 });

        resize.start(pointer('pointerdown', 100));
        window.dispatchEvent(pointer('pointermove', -500));

        expect(resize.currentHeight.value).toBe(200);
    });

    it('reads CSS pixel strings for the limits', async () => {
        const { resize } = await setup({ minHeight: '150px', maxHeight: '400px' });

        resize.start(pointer('pointerdown', 0));
        window.dispatchEvent(pointer('pointermove', 1000));
        expect(resize.currentHeight.value).toBe(400);
        window.dispatchEvent(pointer('pointermove', -1000));
        expect(resize.currentHeight.value).toBe(150);
    });

    it('falls back to 120px when the minimum height cannot be read', async () => {
        const { resize } = await setup({ minHeight: 'auto' });

        resize.start(pointer('pointerdown', 0));
        window.dispatchEvent(pointer('pointermove', -1000));

        expect(resize.currentHeight.value).toBe(120);
    });

    it('has no upper limit without a maximum height', async () => {
        const { resize } = await setup();

        resize.start(pointer('pointerdown', 0));
        window.dispatchEvent(pointer('pointermove', 5000));

        expect(resize.currentHeight.value).toBe(5300);
    });

    it('stops following the pointer once it is released', async () => {
        const { resize, resized } = await setup();
        resize.start(pointer('pointerdown', 0));
        window.dispatchEvent(pointer('pointermove', 10));

        window.dispatchEvent(pointer('pointerup', 10));
        window.dispatchEvent(pointer('pointermove', 90));

        expect(resize.currentHeight.value).toBe(310);
        expect(resized).toHaveBeenCalledTimes(1);
    });

    it('stops following the pointer when the gesture is cancelled', async () => {
        const { resize } = await setup();
        resize.start(pointer('pointerdown', 0));

        window.dispatchEvent(pointer('pointercancel', 0));
        window.dispatchEvent(pointer('pointermove', 90));

        expect(resize.currentHeight.value).toBeNull();
    });

    it('ends an earlier drag when a new one starts', async () => {
        const { resize, resized } = await setup();
        resize.start(pointer('pointerdown', 0));
        resize.start(pointer('pointerdown', 100));

        window.dispatchEvent(pointer('pointermove', 120));

        expect(resized.mock.calls).toEqual([[320]]);
    });

    it('does not resize while locked', async () => {
        const { resize, locked, resized } = await setup();
        locked.value = true;
        const start = pointer('pointerdown', 0);

        resize.start(start);
        window.dispatchEvent(pointer('pointermove', 50));

        expect(start.defaultPrevented).toBe(false);
        expect(resized).not.toHaveBeenCalled();
    });

    it('forgets the dragged height on reset', async () => {
        const { resize } = await setup();
        resize.start(pointer('pointerdown', 0));
        window.dispatchEvent(pointer('pointermove', 20));

        resize.reset();

        expect(resize.currentHeight.value).toBeNull();
    });

    it('stops listening when unmounted mid-drag', async () => {
        const { resize, host, resized } = await setup();
        resize.start(pointer('pointerdown', 0));

        host.unmount();
        window.dispatchEvent(pointer('pointermove', 20));

        expect(resized).not.toHaveBeenCalled();
    });
});
