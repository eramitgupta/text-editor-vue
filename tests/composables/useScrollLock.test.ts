import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { defineComponent, h } from 'vue';
import { useScrollLock } from '../../src/composables/useScrollLock';
import { mountComponent } from '../helpers/component';

const Dialog = defineComponent({
    setup() {
        useScrollLock();
        return () => h('div');
    },
});

function setScrollbarWidth(width: number): void {
    Object.defineProperty(document.documentElement, 'clientWidth', {
        configurable: true,
        value: window.innerWidth - width,
    });
}

beforeEach(() => {
    setScrollbarWidth(0);
});

afterEach(() => {
    Reflect.deleteProperty(document.documentElement, 'clientWidth');
    document.documentElement.removeAttribute('style');
    document.body.removeAttribute('style');
});

describe('useScrollLock', () => {
    it('stops the page from scrolling while mounted', async () => {
        await mountComponent(Dialog);

        expect(document.documentElement.style.overflow).toBe('hidden');
        expect(document.body.style.overflow).toBe('hidden');
    });

    it('puts the earlier page styles back when unmounted', async () => {
        document.documentElement.style.overflow = 'scroll';
        document.body.style.overflow = 'auto';
        document.body.style.paddingRight = '3px';
        const dialog = await mountComponent(Dialog);

        dialog.unmount();

        expect(document.documentElement.style.overflow).toBe('scroll');
        expect(document.body.style.overflow).toBe('auto');
        expect(document.body.style.paddingRight).toBe('3px');
    });

    it('pads the body by the scrollbar width so the page does not shift', async () => {
        setScrollbarWidth(15);
        document.body.style.paddingRight = '10px';

        const dialog = await mountComponent(Dialog);
        expect(document.body.style.paddingRight).toBe('25px');

        dialog.unmount();
        expect(document.body.style.paddingRight).toBe('10px');
    });

    it('leaves the padding alone when the page has no scrollbar', async () => {
        await mountComponent(Dialog);

        expect(document.body.style.paddingRight).toBe('');
    });

    it('keeps the page locked until the last of several dialogs closes', async () => {
        setScrollbarWidth(15);
        const first = await mountComponent(Dialog);
        const second = await mountComponent(Dialog);
        expect(document.body.style.paddingRight).toBe('15px');

        first.unmount();
        expect(document.body.style.overflow).toBe('hidden');

        second.unmount();
        expect(document.body.style.overflow).toBe('');
        expect(document.documentElement.style.overflow).toBe('');
        expect(document.body.style.paddingRight).toBe('');
    });

    it('locks again after every dialog has closed', async () => {
        const first = await mountComponent(Dialog);
        first.unmount();

        await mountComponent(Dialog);

        expect(document.body.style.overflow).toBe('hidden');
    });
});
