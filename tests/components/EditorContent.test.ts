import { describe, expect, it } from 'vitest';
import EditorContent from '../../src/components/EditorContent.vue';
import { mountComponent } from '../helpers/component';

function base(props: Record<string, unknown> = {}): Record<string, unknown> {
    return {
        id: 'editor-1',
        html: '<p>Hello</p>',
        disabled: false,
        readonly: false,
        placeholder: 'Type here',
        empty: false,
        spellcheck: true,
        direction: 'ltr',
        contentClass: 'prose',
        contentStyle: 'color: red;',
        label: 'Rich text',
        ...props,
    };
}

function content(element: HTMLElement): HTMLElement {
    return element.querySelector('[role="textbox"]') as HTMLElement;
}

describe('EditorContent', () => {
    it('renders an editable multiline textbox with the initial html', async () => {
        const { element } = await mountComponent(EditorContent, base());
        const box = content(element);
        expect(box.innerHTML).toBe('<p>Hello</p>');
        expect(box.getAttribute('contenteditable')).toBe('true');
        expect(box.getAttribute('aria-multiline')).toBe('true');
        expect(box.getAttribute('aria-label')).toBe('Rich text');
        expect(box.id).toBe('editor-1');
    });

    it('applies placeholder, spellcheck, direction, class and style', async () => {
        const { element } = await mountComponent(
            EditorContent,
            base({ spellcheck: false, direction: 'rtl' }),
        );
        const box = content(element);
        expect(box.dataset.eragPlaceholder).toBe('Type here');
        expect(box.getAttribute('spellcheck')).toBe('false');
        expect(box.getAttribute('dir')).toBe('rtl');
        expect(box.classList.contains('prose')).toBe(true);
        expect(box.style.color).toBe('red');
    });

    it('marks itself empty so the placeholder shows', async () => {
        const filled = await mountComponent(EditorContent, base());
        expect(content(filled.element).classList.contains('erag-is-empty')).toBe(false);
        const empty = await mountComponent(EditorContent, base({ empty: true }));
        expect(content(empty.element).classList.contains('erag-is-empty')).toBe(true);
    });

    it('is not editable when readonly', async () => {
        const { element } = await mountComponent(EditorContent, base({ readonly: true }));
        expect(content(element).getAttribute('contenteditable')).toBe('false');
        expect(content(element).getAttribute('aria-readonly')).toBe('true');
        expect(content(element).getAttribute('aria-disabled')).toBe('false');
    });

    it('is not editable when disabled', async () => {
        const { element } = await mountComponent(EditorContent, base({ disabled: true }));
        expect(content(element).getAttribute('contenteditable')).toBe('false');
        expect(content(element).getAttribute('aria-disabled')).toBe('true');
    });

    it('does not re-render its html when the prop changes', async () => {
        const { element, setProps } = await mountComponent(EditorContent, base());
        content(element).innerHTML = '<p>Typed</p>';
        await setProps({ html: '<p>Other</p>' });
        expect(content(element).innerHTML).toBe('<p>Typed</p>');
    });

    it('emits ready with its root element', async () => {
        const { element, emitted } = await mountComponent(EditorContent, base());
        expect(emitted.ready?.[0]?.[0]).toBe(content(element));
    });

    it.each([
        ['click', () => new MouseEvent('click')],
        ['focus', () => new FocusEvent('focus')],
        ['blur', () => new FocusEvent('blur')],
        ['input', () => new InputEvent('input')],
        ['beforeinput', () => new InputEvent('beforeinput')],
        ['keydown', () => new KeyboardEvent('keydown', { key: 'a' })],
        ['paste', () => new Event('paste')],
    ])('forwards %s events', async (name, create) => {
        const { element, emitted } = await mountComponent(EditorContent, base());
        const event = create();
        content(element).dispatchEvent(event);
        expect(emitted[name]).toEqual([[event]]);
    });

    it('reports selection changes on keyup and mouseup', async () => {
        const { element, emitted } = await mountComponent(EditorContent, base());
        content(element).dispatchEvent(new KeyboardEvent('keyup'));
        content(element).dispatchEvent(new MouseEvent('mouseup'));
        expect(emitted.selectionchange).toHaveLength(2);
    });
});
