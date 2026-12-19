import { describe, expect, it } from 'vitest';
import ToolbarButton from '../../../src/components/toolbar/ToolbarButton.vue';
import type { ToolbarItemDefinition } from '../../../src/types';
import { mountComponent } from '../../helpers/component';

const bold: ToolbarItemDefinition = { name: 'bold', label: 'Bold', icon: 'bold', command: 'bold' };
const lineHeight: ToolbarItemDefinition = {
    name: 'lineheight',
    label: 'Line height',
    icon: 'line-height',
    dropdown: true,
};

function button(element: HTMLElement): HTMLButtonElement {
    return element.querySelector('button') as HTMLButtonElement;
}

describe('ToolbarButton', () => {
    it('is labelled by the item and shows its icon', async () => {
        const { element } = await mountComponent(ToolbarButton, {
            item: bold,
            active: false,
            available: true,
            disabled: false,
        });
        expect(button(element).getAttribute('aria-label')).toBe('Bold');
        expect(button(element).title).toBe('Bold');
        expect(element.querySelectorAll('svg')).toHaveLength(1);
    });

    it('marks a toggle button pressed when active', async () => {
        const { element, setProps } = await mountComponent(ToolbarButton, {
            item: bold,
            active: false,
            available: false,
            disabled: false,
        });
        expect(button(element).getAttribute('aria-pressed')).toBe('false');
        expect(button(element).hasAttribute('aria-expanded')).toBe(false);
        await setProps({ active: true, available: true });
        expect(button(element).getAttribute('aria-pressed')).toBe('true');
        expect(button(element).classList.contains('erag-is-active')).toBe(true);
        expect(button(element).classList.contains('erag-is-available')).toBe(true);
    });

    it('renders a dropdown as an expandable menu button with a chevron', async () => {
        const { element } = await mountComponent(ToolbarButton, {
            item: lineHeight,
            active: true,
            available: true,
            disabled: false,
        });
        expect(button(element).getAttribute('aria-haspopup')).toBe('menu');
        expect(button(element).getAttribute('aria-expanded')).toBe('true');
        expect(button(element).hasAttribute('aria-pressed')).toBe(false);
        expect(button(element).classList.contains('erag-toolbar__button--dropdown')).toBe(true);
        expect(element.querySelectorAll('svg')).toHaveLength(2);
    });

    it('emits activate with the item and the click event', async () => {
        const { element, emitted } = await mountComponent(ToolbarButton, {
            item: bold,
            active: false,
            available: true,
            disabled: false,
        });
        button(element).click();
        expect(emitted.activate?.[0]?.[0]).toEqual(bold);
        expect(emitted.activate?.[0]?.[1]).toBeInstanceOf(MouseEvent);
    });

    it('keeps the editor selection by preventing mousedown', async () => {
        const { element } = await mountComponent(ToolbarButton, {
            item: bold,
            active: false,
            available: true,
            disabled: false,
        });
        const event = new MouseEvent('mousedown', { cancelable: true });
        button(element).dispatchEvent(event);
        expect(event.defaultPrevented).toBe(true);
    });

    it('is disabled and silent when disabled', async () => {
        const { element, emitted } = await mountComponent(ToolbarButton, {
            item: bold,
            active: false,
            available: true,
            disabled: true,
        });
        expect(button(element).disabled).toBe(true);
        expect(button(element).classList.contains('erag-is-disabled')).toBe(true);
        button(element).click();
        expect(emitted.activate).toBeUndefined();
    });
});
