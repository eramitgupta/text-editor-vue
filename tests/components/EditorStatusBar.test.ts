import { describe, expect, it } from 'vitest';
import { h } from 'vue';
import EditorStatusBar from '../../src/components/EditorStatusBar.vue';
import { mountComponent } from '../helpers/component';

function base(props: Record<string, unknown> = {}): Record<string, unknown> {
    return {
        path: 'p › strong',
        counts: { words: 3, characters: 17 },
        resize: true,
        helpText: 'Press Alt+0 for help',
        disabled: false,
        ...props,
    };
}

function resize(element: HTMLElement): HTMLButtonElement | null {
    return element.querySelector('.erag-statusbar__resize');
}

describe('EditorStatusBar', () => {
    it('shows the element path, counts and help text', async () => {
        const { element } = await mountComponent(EditorStatusBar, base());
        expect(element.querySelector('.erag-statusbar__path')?.textContent).toBe('p › strong');
        const counts = [...element.querySelectorAll('.erag-statusbar__count')];
        expect(counts.map((count) => count.textContent)).toEqual(['3 words', '17 characters']);
        expect(element.querySelector('.erag-statusbar__help')?.textContent).toBe(
            'Press Alt+0 for help',
        );
    });

    it('updates the counts', async () => {
        const { element, setProps } = await mountComponent(EditorStatusBar, base());
        await setProps({ counts: { words: 0, characters: 0 } });
        expect(element.querySelector('.erag-statusbar__count')?.textContent).toBe('0 words');
    });

    it('emits resizeStart from the resize handle', async () => {
        const { element, emitted } = await mountComponent(EditorStatusBar, base());
        expect(resize(element)?.getAttribute('aria-label')).toBe('Resize editor');
        const event = new PointerEvent('pointerdown');
        resize(element)?.dispatchEvent(event);
        expect(emitted.resizeStart).toEqual([[event]]);
    });

    it('hides the resize handle when resize is off', async () => {
        const { element } = await mountComponent(EditorStatusBar, base({ resize: false }));
        expect(resize(element)).toBeNull();
    });

    it('disables the resize handle when disabled', async () => {
        const { element } = await mountComponent(EditorStatusBar, base({ disabled: true }));
        expect(resize(element)?.disabled).toBe(true);
    });

    it('renders the start and end slots only when given', async () => {
        const without = await mountComponent(EditorStatusBar, base());
        expect(without.element.querySelector('.erag-statusbar__slot')).toBeNull();
        without.unmount();
        const { element } = await mountComponent(EditorStatusBar, base(), {
            start: () => h('i', 'left'),
            end: () => h('b', 'right'),
        });
        const slots = [...element.querySelectorAll('.erag-statusbar__slot')];
        expect(slots.map((slot) => slot.innerHTML)).toEqual(['<i>left</i>', '<b>right</b>']);
        expect(element.querySelector('.erag-statusbar')?.firstElementChild).toBe(slots[0]);
    });
});
