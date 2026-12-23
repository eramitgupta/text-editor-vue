import { afterEach } from 'vitest';
import { createApp, h, nextTick, type Component } from 'vue';

interface Mounted {
    element: HTMLElement;
    /** Events the component emitted, by name, in order. */
    emitted: Record<string, unknown[][]>;
    setProps(props: Record<string, unknown>): Promise<void>;
    unmount(): void;
}

const mounted: Array<() => void> = [];

afterEach(() => {
    mounted.splice(0).forEach((unmount) => unmount());
});

/**
 * Mounts a component into the page with `props` and records every event it emits.
 * Vue only, so the tests need no extra test library.
 */
export async function mountComponent(
    component: Component,
    props: Record<string, unknown> = {},
    slots: Record<string, () => unknown> = {},
): Promise<Mounted> {
    const element = document.createElement('div');
    document.body.append(element);
    const emitted: Record<string, unknown[][]> = {};
    let current = { ...props };
    let refresh: () => void = () => undefined;
    const app = createApp({
        data: () => ({ version: 0 }),
        created() {
            refresh = () => {
                this.version += 1;
            };
        },
        render() {
            void this.version;
            const handlers: Record<string, (...args: unknown[]) => void> = {};
            const emits = (component as { emits?: string[] | Record<string, unknown> }).emits;
            const names = Array.isArray(emits) ? emits : Object.keys(emits ?? {});
            for (const name of names) {
                const key = `on${name.charAt(0).toUpperCase()}${name.slice(1)}`;
                const own = current[key];
                handlers[key] = (...args: unknown[]) => {
                    (emitted[name] ??= []).push(args);
                    if (typeof own === 'function') own(...args);
                };
            }
            return h(component, { ...current, ...handlers }, slots);
        },
    });
    app.mount(element);
    await nextTick();
    const unmount = () => {
        app.unmount();
        element.remove();
    };
    mounted.push(unmount);
    return {
        element,
        emitted,
        async setProps(props) {
            current = { ...current, ...props };
            refresh();
            await nextTick();
        },
        unmount,
    };
}
