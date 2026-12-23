import { describe, expect, it } from 'vitest';
import { h, nextTick } from 'vue';
import Editor from '../../src/components/Editor.vue';
import type { EditorControls, EditorInit } from '../../src/types';
import { mountComponent } from '../helpers/component';

async function settle(): Promise<void> {
    await nextTick();
    await new Promise((resolve) => requestAnimationFrame(() => resolve(undefined)));
    await nextTick();
}

async function mountEditor(
    props: Record<string, unknown> = {},
    slots: Record<string, () => unknown> = {},
) {
    const values: string[] = [];
    const mounted = await mountComponent(
        Editor,
        { 'onUpdate:modelValue': (value: string) => values.push(value), ...props },
        slots,
    );
    await settle();
    const content = mounted.element.querySelector('[role="textbox"]') as HTMLElement;
    return { ...mounted, values, content };
}

function toolbarButton(element: HTMLElement, label: string): HTMLButtonElement {
    return element.querySelector(
        `.erag-toolbar__button[aria-label="${label}"]`,
    ) as HTMLButtonElement;
}

function menuButton(element: HTMLElement, label: string): HTMLButtonElement {
    return element.querySelector(
        `.erag-menubar__button[aria-label="${label}"]`,
    ) as HTMLButtonElement;
}

function menuItem(element: HTMLElement, label: string): HTMLButtonElement | undefined {
    return [...element.querySelectorAll<HTMLButtonElement>('.erag-menu__item')].find(
        (button) => button.querySelector('.erag-menu__label')?.textContent === label,
    );
}

function dialog(): HTMLElement | null {
    return document.body.querySelector('[role="dialog"]');
}

function dialogButton(label: string): HTMLButtonElement | undefined {
    return [...(dialog()?.querySelectorAll('button') ?? [])].find(
        (item) => item.textContent?.trim() === label,
    );
}

/** Selects the text of the first element matching `selector` inside the editor. */
async function selectText(content: HTMLElement, selector: string): Promise<void> {
    const target = content.querySelector(selector) as HTMLElement;
    const range = document.createRange();
    range.selectNodeContents(target);
    const selection = document.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    document.dispatchEvent(new Event('selectionchange'));
    await settle();
}

async function typeInto(content: HTMLElement, html: string): Promise<void> {
    content.innerHTML = html;
    content.dispatchEvent(new InputEvent('input', { inputType: 'insertText', bubbles: true }));
    await settle();
}

async function press(content: HTMLElement, key: string, options: KeyboardEventInit = {}) {
    const event = new KeyboardEvent('keydown', {
        key,
        bubbles: true,
        cancelable: true,
        ...options,
    });
    content.dispatchEvent(event);
    await settle();
    return event;
}

describe('Editor', () => {
    describe('v-model', () => {
        it('renders the initial model value', async () => {
            const { content } = await mountEditor({
                modelValue: '<p>Hello <strong>world</strong></p>',
            });
            expect(content.innerHTML).toBe('<p>Hello <strong>world</strong></p>');
        });

        it('emits update:modelValue and input when the content is edited', async () => {
            const { content, values, emitted } = await mountEditor({ modelValue: '<p>a</p>' });
            await typeInto(content, '<p>ab</p>');
            expect(values).toEqual(['<p>ab</p>']);
            expect(emitted.input).toHaveLength(1);
        });

        it('does not emit when the content is unchanged', async () => {
            const { content, values } = await mountEditor({ modelValue: '<p>a</p>' });
            content.dispatchEvent(new InputEvent('input', { bubbles: true }));
            await settle();
            expect(values).toEqual([]);
        });

        it('shows a new model value set from outside', async () => {
            const { content, setProps, values } = await mountEditor({ modelValue: '<p>a</p>' });
            await setProps({ modelValue: '<h2>New</h2>' });
            await settle();
            expect(content.innerHTML).toBe('<h2>New</h2>');
            expect(values).toEqual([]);
        });

        it('sanitizes unsafe html from the model value', async () => {
            const { content, setProps } = await mountEditor({
                modelValue:
                    '<p onclick="steal()">Hi</p><script>alert(1)</script><a href="javascript:alert(1)">x</a><img src="x.png" onerror="alert(1)">',
            });
            const check = (): void => {
                expect(content.querySelector('script')).toBeNull();
                expect(content.innerHTML).not.toMatch(/onclick|onerror|javascript:/i);
            };
            check();
            expect(content.textContent).toContain('Hi');
            await setProps({ modelValue: '<p>ok</p><p><a href=" JaVaScRiPt:alert(2)">y</a></p>' });
            await settle();
            check();
            expect(content.textContent).toBe('oky');
        });

        it('submits the html through a hidden input when named', async () => {
            const { element, content } = await mountEditor({
                modelValue: '<p>a</p>',
                name: 'body',
            });
            const hidden = element.querySelector('input[type="hidden"]') as HTMLInputElement;
            expect(hidden.name).toBe('body');
            expect(hidden.value).toBe('<p>a</p>');
            await typeInto(content, '<p>b</p>');
            expect(hidden.value).toBe('<p>b</p>');
        });
    });

    describe('init options', () => {
        it('shows menubar, toolbar and statusbar by default', async () => {
            const { element } = await mountEditor();
            expect(element.querySelector('.erag-menubar')).not.toBeNull();
            expect(element.querySelector('.erag-toolbar')).not.toBeNull();
            expect(element.querySelector('.erag-statusbar')).not.toBeNull();
        });

        it('hides menubar, toolbar and statusbar when turned off', async () => {
            const init: EditorInit = { menubar: false, toolbar: false, statusbar: false };
            const { element } = await mountEditor({ init });
            expect(element.querySelector('.erag-menubar')).toBeNull();
            expect(element.querySelector('.erag-toolbar')).toBeNull();
            expect(element.querySelector('.erag-statusbar')).toBeNull();
        });

        it('puts the toolbar first without a menubar', async () => {
            const { element } = await mountEditor({ init: { menubar: false } });
            expect(element.querySelector('.erag-editor')?.classList).toContain(
                'erag-editor--toolbar-first',
            );
        });

        it('limits the menubar and toolbar to the configured items', async () => {
            const { element } = await mountEditor({
                init: { menubar: ['file', 'help'], toolbar: 'bold italic' },
            });
            const menus = [...element.querySelectorAll('.erag-menubar__button')];
            expect(menus.map((menu) => menu.getAttribute('aria-label'))).toEqual(['File', 'Help']);
            const buttons = [...element.querySelectorAll('.erag-toolbar__button')];
            expect(buttons.map((button) => button.getAttribute('aria-label'))).toEqual([
                'Bold',
                'Italic',
            ]);
        });

        it('applies placeholder, direction, spellcheck and size', async () => {
            const { element, content } = await mountEditor({
                init: {
                    placeholder: 'Start typing',
                    direction: 'rtl',
                    spellcheck: false,
                    width: 500,
                    height: '300px',
                },
            });
            expect(content.dataset.eragPlaceholder).toBe('Start typing');
            expect(content.getAttribute('dir')).toBe('rtl');
            expect(content.getAttribute('spellcheck')).toBe('false');
            const shell = element.querySelector('.erag-editor') as HTMLElement;
            expect(shell.style.width).toBe('500px');
            expect(shell.style.getPropertyValue('--erag-editor-height')).toBe('300px');
        });

        it('labels the content with id and aria label', async () => {
            const { content } = await mountEditor({ id: 'bio', ariaLabel: 'Biography' });
            expect(content.id).toBe('bio');
            expect(content.getAttribute('aria-label')).toBe('Biography');
        });

        it.each<[string, Record<string, unknown>]>([
            ['readonly prop', { readonly: true }],
            ['init.readonly', { init: { readonly: true } }],
        ])('blocks editing with the %s', async (_name, props) => {
            const { element, content, values } = await mountEditor({
                modelValue: '<p>a</p>',
                ...props,
            });
            expect(content.getAttribute('contenteditable')).toBe('false');
            expect(element.querySelector('.erag-editor')?.classList).toContain('erag-is-readonly');
            expect(toolbarButton(element, 'Bold').disabled).toBe(true);
            expect(toolbarButton(element, 'Preview').disabled).toBe(false);
            await selectText(content, 'p');
            await press(content, 'b', { ctrlKey: true });
            expect(content.innerHTML).toBe('<p>a</p>');
            expect(values).toEqual([]);
        });

        it('opens read-only dialogs but not editing dialogs when readonly', async () => {
            const { element, content } = await mountEditor({ readonly: true });
            await press(content, 'k', { ctrlKey: true });
            expect(dialog()).toBeNull();
            toolbarButton(element, 'Preview').click();
            await settle();
            expect(dialog()?.getAttribute('aria-label')).toBe('Preview');
        });

        it('disables the whole editor when disabled', async () => {
            const { element, content } = await mountEditor({ disabled: true });
            expect(content.getAttribute('contenteditable')).toBe('false');
            expect(content.getAttribute('aria-disabled')).toBe('true');
            expect(element.querySelector('.erag-editor')?.classList).toContain('erag-is-disabled');
            const buttons = [
                ...element.querySelectorAll<HTMLButtonElement>(
                    '.erag-toolbar__button, .erag-menubar__button',
                ),
            ];
            expect(buttons.every((button) => button.disabled)).toBe(true);
        });

        it('turns readonly on and off with the prop', async () => {
            const { content, setProps } = await mountEditor({ readonly: true });
            expect(content.getAttribute('contenteditable')).toBe('false');
            await setProps({ readonly: false });
            expect(content.getAttribute('contenteditable')).toBe('true');
        });
    });

    describe('headless', () => {
        it('renders only the content, without the built-in interface', async () => {
            const { element, content } = await mountEditor({ init: { headless: true } });

            expect(element.querySelector('.erag-menubar')).toBeNull();
            expect(element.querySelector('.erag-toolbar')).toBeNull();
            expect(element.querySelector('.erag-statusbar')).toBeNull();
            expect(content.getAttribute('contenteditable')).toBe('true');
            const shell = element.querySelector('.erag-editor') as HTMLElement;
            expect(shell.classList.contains('erag-editor--headless')).toBe(true);
            expect(shell.style.getPropertyValue('--erag-editor-height')).toBe('auto');
        });

        it('keeps the default frame when headless is off', async () => {
            const { element } = await mountEditor();

            expect(element.querySelector('.erag-editor--headless')).toBeNull();
        });

        it('formats the selection from a custom toolbar and shows its state', async () => {
            const slot = (controls: EditorControls) => [
                h(
                    'button',
                    {
                        class: 'my-bold',
                        'aria-pressed': controls.isActive('bold'),
                        onClick: () => controls.runCommand('bold'),
                    },
                    'Bold',
                ),
                h('button', { class: 'my-undo', disabled: !controls.canRun('undo') }, 'Undo'),
            ];
            const { element, content, values } = await mountEditor(
                { modelValue: '<p>hello</p>', init: { headless: true } },
                { controls: slot as () => unknown },
            );
            const bold = element.querySelector('.my-bold') as HTMLButtonElement;
            const undo = element.querySelector('.my-undo') as HTMLButtonElement;
            expect(undo.disabled).toBe(true);
            await selectText(content, 'p');

            bold.click();
            await settle();

            expect(values.at(-1)).toBe('<p><strong>hello</strong></p>');
            expect(bold.getAttribute('aria-pressed')).toBe('true');
            expect(undo.disabled).toBe(false);
        });

        it('opens built-in dialogs and blocks from the controls', async () => {
            let controls: EditorControls | undefined;
            const slot = (value: EditorControls) => {
                controls = value;
                return [h('i', value.isActive('formatBlock', 'h2') ? 'heading' : 'text')];
            };
            const { element, content, values } = await mountEditor(
                { modelValue: '<p>hello</p>', init: { headless: true } },
                { controls: slot as () => unknown },
            );
            await selectText(content, 'p');

            controls?.runCommand('formatBlock', 'h2');
            await settle();
            controls?.openDialog('link');
            await settle();

            expect(values.at(-1)).toBe('<h2>hello</h2>');
            expect(element.querySelector('i')?.textContent).toBe('heading');
            expect(dialog()).not.toBeNull();
        });

        it('does not run commands while readonly', async () => {
            let controls: EditorControls | undefined;
            const slot = (value: EditorControls) => {
                controls = value;
                return [];
            };
            const { content, values } = await mountEditor(
                { modelValue: '<p>hello</p>', readonly: true, init: { headless: true } },
                { controls: slot as () => unknown },
            );
            await selectText(content, 'p');

            controls?.runCommand('bold');
            await settle();

            expect(controls?.canRun('bold')).toBe(false);
            expect(values).toEqual([]);
        });
    });

    describe('formatting', () => {
        it('bolds the selection from the toolbar', async () => {
            const { element, content, values } = await mountEditor({
                modelValue: '<p>Hello <span>world</span></p>',
            });
            await selectText(content, 'span');
            toolbarButton(element, 'Bold').click();
            await settle();
            expect(content.querySelector('strong')?.textContent).toBe('world');
            expect(values.at(-1)).toContain('<strong>world</strong>');
            expect(toolbarButton(element, 'Bold').getAttribute('aria-pressed')).toBe('true');
        });

        it('italicises and underlines the selection from the toolbar', async () => {
            const { element, content } = await mountEditor({ modelValue: '<p>text</p>' });
            await selectText(content, 'p');
            toolbarButton(element, 'Italic').click();
            await settle();
            await selectText(content, 'p');
            toolbarButton(element, 'Underline').click();
            await settle();
            expect(content.querySelector('em')?.textContent).toBe('text');
            expect(content.querySelector('u')?.textContent).toBe('text');
        });

        it('changes the block format from the blocks select', async () => {
            const { element, content, values } = await mountEditor({ modelValue: '<p>Title</p>' });
            await selectText(content, 'p');
            const blocks = element.querySelector(
                'select[aria-label="Blocks"]',
            ) as HTMLSelectElement;
            blocks.value = 'h2';
            blocks.dispatchEvent(new Event('change'));
            await settle();
            expect(content.innerHTML).toBe('<h2>Title</h2>');
            expect(values.at(-1)).toBe('<h2>Title</h2>');
        });

        it('bolds with the Ctrl+B shortcut', async () => {
            const { content } = await mountEditor({ modelValue: '<p>key</p>' });
            await selectText(content, 'p');
            const event = await press(content, 'b', { ctrlKey: true });
            expect(event.defaultPrevented).toBe(true);
            expect(content.querySelector('strong')?.textContent).toBe('key');
        });

        it('bolds from the Format menu', async () => {
            const { element, content } = await mountEditor({ modelValue: '<p>menu</p>' });
            await selectText(content, 'p');
            menuButton(element, 'Format').click();
            await nextTick();
            menuItem(element, 'Bold')?.click();
            await settle();
            expect(content.querySelector('strong')?.textContent).toBe('menu');
            expect(element.querySelector('.erag-menubar__entry > .erag-menu')).toBeNull();
        });
    });

    describe('select all and checklist', () => {
        it('saves the checklist made with the whole editor selected', async () => {
            const { element, content, values } = await mountEditor({
                modelValue: '<p>item one</p><p>item two</p>',
            });
            content.focus();
            document.getSelection()?.selectAllChildren(content);
            await settle();
            menuButton(element, 'Insert').click();
            await nextTick();
            menuItem(element, 'Checklist')?.click();
            await settle();

            expect(content.querySelectorAll('ul[data-erag-checklist] > li')).toHaveLength(2);
            expect(values.at(-1)).toBe(content.innerHTML);
        });
    });

    describe('undo and redo', () => {
        it('undoes and redoes a command from the toolbar', async () => {
            const { element, content, values } = await mountEditor({ modelValue: '<p>word</p>' });
            expect(toolbarButton(element, 'Undo').disabled).toBe(true);
            await selectText(content, 'p');
            toolbarButton(element, 'Bold').click();
            await settle();
            expect(toolbarButton(element, 'Undo').disabled).toBe(false);
            toolbarButton(element, 'Undo').click();
            await settle();
            expect(content.innerHTML).toBe('<p>word</p>');
            expect(values.at(-1)).toBe('<p>word</p>');
            expect(toolbarButton(element, 'Redo').disabled).toBe(false);
            toolbarButton(element, 'Redo').click();
            await settle();
            expect(content.innerHTML).toBe('<p><strong>word</strong></p>');
        });

        it('undoes and redoes typing with the keyboard', async () => {
            const { content } = await mountEditor({ modelValue: '<p>a</p>' });
            await typeInto(content, '<p>changed</p>');
            await press(content, 'z', { ctrlKey: true });
            expect(content.innerHTML).toBe('<p>a</p>');
            await press(content, 'z', { ctrlKey: true, shiftKey: true });
            expect(content.innerHTML).toBe('<p>changed</p>');
            await press(content, 'z', { metaKey: true });
            await press(content, 'y', { ctrlKey: true });
            expect(content.innerHTML).toBe('<p>changed</p>');
        });

        it('starts a fresh history when the model value is replaced', async () => {
            const { element, content, setProps } = await mountEditor({ modelValue: '<p>a</p>' });
            await typeInto(content, '<p>b</p>');
            await setProps({ modelValue: '<p>c</p>' });
            await settle();
            expect(toolbarButton(element, 'Undo').disabled).toBe(true);
        });
    });

    describe('menus and dialogs', () => {
        it('opens a menubar menu', async () => {
            const { element } = await mountEditor();
            menuButton(element, 'Edit').click();
            await nextTick();
            expect(menuButton(element, 'Edit').getAttribute('aria-expanded')).toBe('true');
            expect(menuItem(element, 'Undo')).toBeDefined();
        });

        it('opens a dialog from a menu item and closes it', async () => {
            const { element } = await mountEditor();
            menuButton(element, 'Help').click();
            await nextTick();
            menuItem(element, 'About')?.click();
            await settle();
            expect(dialog()?.getAttribute('aria-label')).toBe('About');
            window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
            await settle();
            expect(dialog()).toBeNull();
        });

        it('inserts a link through the link dialog', async () => {
            const { element, content, values } = await mountEditor({
                modelValue: '<p>Visit site</p>',
            });
            await selectText(content, 'p');
            toolbarButton(element, 'Insert link').click();
            await settle();
            expect(dialog()?.getAttribute('aria-label')).toBe('Insert/edit link');
            const url = dialog()?.querySelector('input') as HTMLInputElement;
            url.value = 'https://example.com';
            url.dispatchEvent(new Event('input'));
            dialogButton('Save')?.click();
            await settle();
            expect(dialog()).toBeNull();
            expect(content.querySelector('a')?.getAttribute('href')).toBe('https://example.com');
            expect(values.at(-1)).toContain('href="https://example.com"');
        });

        it('refuses a javascript: link', async () => {
            const { content } = await mountEditor({ modelValue: '<p>x</p>' });
            await selectText(content, 'p');
            await press(content, 'k', { ctrlKey: true });
            const url = dialog()?.querySelector('input') as HTMLInputElement;
            url.value = 'javascript:alert(1)';
            url.dispatchEvent(new Event('input'));
            dialogButton('Save')?.click();
            await settle();
            expect(dialog()).not.toBeNull();
            expect(content.querySelector('a')).toBeNull();
        });

        it('applies edited source and sanitizes it', async () => {
            const { element, content, values } = await mountEditor({ modelValue: '<p>a</p>' });
            toolbarButton(element, 'Source code').click();
            await settle();
            const source = dialog()?.querySelector('textarea') as HTMLTextAreaElement;
            expect(source.value).toBe('<p>a</p>');
            source.value = '<p>b</p><script>alert(1)</script>';
            source.dispatchEvent(new Event('input'));
            dialogButton('Apply')?.click();
            await settle();
            expect(content.innerHTML).toBe('<p>b</p>');
            expect(values.at(-1)).toBe('<p>b</p>');
        });

        it('opens the shortcuts dialog with Alt+0', async () => {
            const { content } = await mountEditor();
            await press(content, '0', { altKey: true });
            expect(dialog()?.getAttribute('aria-label')).toBe('Shortcuts');
        });

        it('inserts a table from the table dialog', async () => {
            const { element, content } = await mountEditor({ modelValue: '<p>x</p>' });
            await selectText(content, 'p');
            toolbarButton(element, 'Insert table').click();
            await settle();
            const cells = dialog()?.querySelectorAll<HTMLButtonElement>('.erag-table-grid__cell');
            cells?.[1]?.click();
            await settle();
            expect(content.querySelectorAll('table tr')).toHaveLength(1);
            expect(content.querySelectorAll('table tr:first-child > *')).toHaveLength(2);
        });
    });

    describe('events', () => {
        it('emits ready with the content element', async () => {
            const { emitted, content } = await mountEditor();
            expect(emitted.ready?.[0]?.[0]).toBe(content);
        });

        it('emits focus, blur and click', async () => {
            const { emitted, content } = await mountEditor();
            content.dispatchEvent(new FocusEvent('focus'));
            content.dispatchEvent(new MouseEvent('click', { bubbles: true }));
            content.dispatchEvent(new FocusEvent('blur'));
            expect(emitted.focus).toHaveLength(1);
            expect(emitted.click).toHaveLength(1);
            expect(emitted.blur).toHaveLength(1);
        });

        it('emits change on blur only when the content changed', async () => {
            const { emitted, content } = await mountEditor({ modelValue: '<p>a</p>' });
            content.dispatchEvent(new FocusEvent('blur'));
            expect(emitted.change).toBeUndefined();
            await typeInto(content, '<p>b</p>');
            content.dispatchEvent(new FocusEvent('blur'));
            content.dispatchEvent(new FocusEvent('blur'));
            expect(emitted.change).toEqual([['<p>b</p>']]);
        });

        it('emits keydown', async () => {
            const { emitted, content } = await mountEditor();
            await press(content, 'x');
            expect((emitted.keydown?.[0]?.[0] as KeyboardEvent).key).toBe('x');
        });

        it('emits selection-change for selections inside the editor only', async () => {
            const { emitted, content } = await mountEditor({ modelValue: '<p>sel</p>' });
            const outside = document.createElement('p');
            outside.textContent = 'outside';
            document.body.append(outside);
            const range = document.createRange();
            range.selectNodeContents(outside);
            document.getSelection()?.removeAllRanges();
            document.getSelection()?.addRange(range);
            document.dispatchEvent(new Event('selectionchange'));
            expect(emitted['selection-change']).toBeUndefined();
            await selectText(content, 'p');
            expect(emitted['selection-change']?.[0]?.[0]).toBe(document.getSelection());
            outside.remove();
        });

        it('emits image-upload-error for a rejected pasted image and shows it', async () => {
            const { element, emitted, content } = await mountEditor({
                init: { imagesUploadHandler: async () => 'https://cdn.test/a.png' },
            });
            const file = new File(['x'], 'a.bmp', { type: 'image/bmp' });
            const paste = Object.assign(new Event('paste', { cancelable: true }), {
                clipboardData: { files: [file], getData: () => '' },
            });
            content.dispatchEvent(paste);
            await settle();
            expect(emitted.paste).toHaveLength(1);
            expect(emitted['image-upload-error']).toEqual([
                [{ file, message: 'Invalid image type.' }],
            ]);
            const alert = element.querySelector('.erag-editor__upload-error') as HTMLElement;
            expect(alert.textContent).toContain('Invalid image type.');
            (alert.querySelector('button') as HTMLButtonElement).click();
            await nextTick();
            expect(element.querySelector('.erag-editor__upload-error')).toBeNull();
        });

        it('sanitizes pasted html', async () => {
            const { content, values } = await mountEditor({ modelValue: '<p>|</p>' });
            const text = content.querySelector('p')?.firstChild as Text;
            const range = document.createRange();
            range.setStart(text, 1);
            range.collapse(true);
            document.getSelection()?.removeAllRanges();
            document.getSelection()?.addRange(range);
            const paste = Object.assign(new Event('paste', { cancelable: true }), {
                clipboardData: {
                    files: [],
                    getData: (type: string) =>
                        type === 'text/html'
                            ? '<b onclick="x()">bold</b><script>bad()</script>'
                            : '',
                },
            });
            content.dispatchEvent(paste);
            await settle();
            expect(paste.defaultPrevented).toBe(true);
            expect(content.textContent).toContain('bold');
            expect(content.innerHTML).not.toMatch(/onclick|script/);
            expect(values.at(-1)).not.toMatch(/onclick|script/);
        });
    });

    describe('status bar', () => {
        it('counts words and characters', async () => {
            const { element, content } = await mountEditor({ modelValue: '<p>one two</p>' });
            const counts = (): string[] =>
                [...element.querySelectorAll('.erag-statusbar__count')].map(
                    (count) => count.textContent ?? '',
                );
            expect(counts()).toEqual(['2 words', '7 characters']);
            await typeInto(content, '<p>one two three</p>');
            expect(counts()[0]).toBe('3 words');
        });
    });

    describe('slots', () => {
        it('renders the toolbar, menubar and statusbar slots', async () => {
            const { element } = await mountEditor(
                {},
                {
                    'toolbar-start': () => h('i', { class: 'ts' }),
                    'toolbar-end': () => h('i', { class: 'te' }),
                    'menubar-end': () => h('i', { class: 'me' }),
                    'statusbar-start': () => h('i', { class: 'ss' }),
                    'statusbar-end': () => h('i', { class: 'se' }),
                },
            );
            expect(element.querySelector('[data-erag-toolbar-start] .ts')).not.toBeNull();
            expect(element.querySelector('[data-erag-toolbar-end] .te')).not.toBeNull();
            expect(element.querySelector('.erag-menubar__end .me')).not.toBeNull();
            const statusSlots = element.querySelectorAll('.erag-statusbar__slot');
            expect(statusSlots[0]?.querySelector('.ss')).not.toBeNull();
            expect(statusSlots[1]?.querySelector('.se')).not.toBeNull();
        });

        it('shows the empty slot for an empty editor', async () => {
            const { element } = await mountEditor(
                { modelValue: '' },
                { empty: () => h('span', { class: 'nothing' }, 'Nothing yet') },
            );
            expect(element.querySelector('.erag-editor__empty .nothing')?.textContent).toBe(
                'Nothing yet',
            );
        });

        it('does not show the empty slot for an editor with content', async () => {
            const { element } = await mountEditor(
                { modelValue: '<p>text</p>' },
                { empty: () => h('span', { class: 'nothing' }, 'Nothing yet') },
            );
            expect(element.querySelector('.erag-editor__empty')).toBeNull();
        });
    });
});
