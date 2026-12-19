import { describe, expect, it } from 'vitest';
import { defineComponent, h, nextTick, shallowRef } from 'vue';
import { useFloatingPosition, VIEWPORT_PADDING } from '../../src/composables/useFloatingPosition';
import { mountComponent } from '../helpers/component';

type Floating = ReturnType<typeof useFloatingPosition>;

function box(rect: DOMRect | (() => DOMRect)): HTMLElement {
    const element = document.createElement('div');
    element.getBoundingClientRect = typeof rect === 'function' ? rect : () => rect;
    document.body.append(element);
    return element;
}

async function setup(
    triggerRect: DOMRect | (() => DOMRect),
    panelRect: DOMRect | null,
    boundaryRect?: DOMRect,
) {
    const trigger = shallowRef<HTMLElement | null>(box(triggerRect));
    const panel = shallowRef<HTMLElement | null>(panelRect ? box(panelRect) : null);
    const boundary = boundaryRect ? shallowRef<HTMLElement | null>(box(boundaryRect)) : undefined;
    let api: Floating | undefined;
    const host = await mountComponent(
        defineComponent({
            setup() {
                api = useFloatingPosition(trigger, panel, boundary);
                return () => h('div');
            },
        }),
    );
    await settle();
    return { floating: api as Floating, trigger, panel, host };
}

async function settle(): Promise<void> {
    await new Promise((resolve) => requestAnimationFrame(() => resolve(undefined)));
    await nextTick();
    await nextTick();
}

const PANEL = new DOMRect(0, 0, 200, 100);

describe('useFloatingPosition', () => {
    it('stays off screen until there is a panel to place', async () => {
        const { floating } = await setup(new DOMRect(100, 100, 80, 20), null);

        expect(floating.style.value).toEqual({
            position: 'fixed',
            left: '-9999px',
            top: '-9999px',
        });
    });

    it('places the panel below the trigger, left aligned', async () => {
        const { floating } = await setup(new DOMRect(100, 100, 80, 20), PANEL);

        expect(floating.style.value).toEqual({ position: 'fixed', left: '100px', top: '126px' });
    });

    it('flips above the trigger when there is no room below', async () => {
        const { floating } = await setup(new DOMRect(100, 680, 80, 20), PANEL);

        expect(floating.style.value.top).toBe(`${680 - 100 - 6}px`);
    });

    it('stays below when there is even less room above', async () => {
        const { floating } = await setup(new DOMRect(100, 50, 80, 20), new DOMRect(0, 0, 200, 900));

        expect(floating.style.value.top).toBe(`${VIEWPORT_PADDING}px`);
    });

    it('keeps the panel inside the right edge of the window', async () => {
        const { floating } = await setup(new DOMRect(1000, 100, 20, 20), PANEL);

        expect(floating.style.value.left).toBe(`${window.innerWidth - VIEWPORT_PADDING - 200}px`);
    });

    it('keeps the panel inside the left edge of the window', async () => {
        const { floating } = await setup(new DOMRect(-50, 100, 20, 20), PANEL);

        expect(floating.style.value.left).toBe(`${VIEWPORT_PADDING}px`);
    });

    it('keeps the panel inside a boundary element', async () => {
        const { floating } = await setup(
            new DOMRect(380, 100, 20, 20),
            PANEL,
            new DOMRect(50, 50, 400, 400),
        );

        expect(floating.style.value).toEqual({
            position: 'fixed',
            left: `${450 - VIEWPORT_PADDING - 200}px`,
            top: '126px',
        });
    });

    it('hides the panel when the trigger is outside the boundary', async () => {
        const { floating } = await setup(
            new DOMRect(100, 600, 20, 20),
            PANEL,
            new DOMRect(0, 0, 400, 400),
        );

        expect(floating.style.value).toMatchObject({ visibility: 'hidden', pointerEvents: 'none' });
    });

    it('keeps the chosen side for the same trigger and chooses again for a new one', async () => {
        let triggerRect = new DOMRect(100, 680, 80, 20);
        const { floating, trigger } = await setup(() => triggerRect, PANEL);
        expect(floating.style.value.top).toBe('574px');

        triggerRect = new DOMRect(100, 400, 80, 20);
        floating.update();
        await settle();
        expect(floating.style.value.top).toBe('294px');

        trigger.value = box(new DOMRect(100, 400, 80, 20));
        await nextTick();
        await settle();
        expect(floating.style.value.top).toBe('426px');
    });

    it('repositions when the window resizes', async () => {
        let triggerRect = new DOMRect(100, 100, 80, 20);
        const { floating } = await setup(() => triggerRect, PANEL);

        triggerRect = new DOMRect(300, 100, 80, 20);
        window.dispatchEvent(new Event('resize'));
        await settle();

        expect(floating.style.value.left).toBe('300px');
    });

    it('stops repositioning once unmounted', async () => {
        let triggerRect = new DOMRect(100, 100, 80, 20);
        const { floating, host } = await setup(() => triggerRect, PANEL);
        host.unmount();

        triggerRect = new DOMRect(300, 100, 80, 20);
        window.dispatchEvent(new Event('resize'));
        await settle();

        expect(floating.style.value.left).toBe('100px');
    });
});
