import { afterEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, h, nextTick, shallowRef } from 'vue';
import { useChecklistCheckboxes } from '../../src/composables/useChecklistCheckboxes';
import { mountComponent } from '../helpers/component';
import { mount } from '../helpers/editor';

const CHECKLIST =
    '<ul data-erag-checklist="true"><li data-erag-checklist-item="true">' +
    '<input type="checkbox" data-erag-checklist-checkbox="true">Task</li></ul>';

async function setup(html = CHECKLIST) {
    const element = mount(html);
    const root = shallowRef<HTMLElement | null>(element);
    const locked = shallowRef(false);
    const changed = vi.fn();
    const host = await mountComponent(
        defineComponent({
            setup() {
                useChecklistCheckboxes(root, locked, changed);
                return () => h('div');
            },
        }),
    );
    const checkbox = element.querySelector('input') as HTMLInputElement;
    return { element, root, locked, changed, host, checkbox };
}

function click(target: Element): MouseEvent {
    const event = new MouseEvent('click', { bubbles: true, cancelable: true });
    target.dispatchEvent(event);
    return event;
}

function pointerUp(target: Element): void {
    target.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
}

afterEach(() => {
    vi.useRealTimers();
});

describe('useChecklistCheckboxes', () => {
    it('toggles a checklist box on click and reports the change', async () => {
        const { checkbox, changed } = await setup();

        click(checkbox);
        expect(checkbox.hasAttribute('checked')).toBe(true);
        expect(checkbox.checked).toBe(true);

        click(checkbox);
        expect(checkbox.hasAttribute('checked')).toBe(false);
        expect(checkbox.checked).toBe(false);
        expect(changed).toHaveBeenCalledTimes(2);
    });

    it('blocks the click while the editor is locked', async () => {
        const { checkbox, locked, changed } = await setup();
        locked.value = true;

        const event = click(checkbox);

        expect(event.defaultPrevented).toBe(true);
        expect(checkbox.hasAttribute('checked')).toBe(false);
        expect(changed).not.toHaveBeenCalled();
    });

    it('ignores clicks on anything but a checklist box', async () => {
        const { element, changed } = await setup('<p>text</p><input type="checkbox">' + CHECKLIST);

        click(element.querySelector('p') as Element);
        click(element.querySelector('input:not([data-erag-checklist-checkbox])') as Element);

        expect(changed).not.toHaveBeenCalled();
    });

    it('toggles on a pointerup that no click follows', async () => {
        vi.useFakeTimers();
        const { checkbox, changed } = await setup();

        pointerUp(checkbox);
        expect(changed).not.toHaveBeenCalled();
        vi.runAllTimers();

        expect(checkbox.hasAttribute('checked')).toBe(true);
        expect(changed).toHaveBeenCalledTimes(1);
    });

    it('toggles only once when a click follows the pointerup', async () => {
        vi.useFakeTimers();
        const { checkbox, changed } = await setup();

        pointerUp(checkbox);
        click(checkbox);
        vi.runAllTimers();

        expect(checkbox.hasAttribute('checked')).toBe(true);
        expect(changed).toHaveBeenCalledTimes(1);
    });

    it('ignores a pointerup while locked', async () => {
        vi.useFakeTimers();
        const { checkbox, locked, changed } = await setup();
        locked.value = true;

        pointerUp(checkbox);
        vi.runAllTimers();

        expect(changed).not.toHaveBeenCalled();
    });

    it('moves its listeners to a new editor element', async () => {
        const { root, checkbox, changed } = await setup();
        const next = mount(CHECKLIST);
        root.value = next;
        await nextTick();

        click(checkbox);
        expect(changed).not.toHaveBeenCalled();

        click(next.querySelector('input') as Element);
        expect(changed).toHaveBeenCalledTimes(1);
    });

    it('stops listening and drops a pending toggle when unmounted', async () => {
        vi.useFakeTimers();
        const { checkbox, changed, host } = await setup();
        pointerUp(checkbox);

        host.unmount();
        vi.runAllTimers();
        click(checkbox);

        expect(changed).not.toHaveBeenCalled();
    });
});
