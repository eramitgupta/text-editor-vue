import { describe, expect, it } from 'vitest';
import { h, nextTick } from 'vue';
import EditorToolbar from '../../src/components/EditorToolbar.vue';
import { normalizeEditorConfig } from '../../src/utils/config';
import { mountComponent } from '../helpers/component';

function base(props: Record<string, unknown> = {}): Record<string, unknown> {
    return {
        toolbar: true,
        config: normalizeEditorConfig(),
        activeCommands: {},
        availableCommands: { undo: true, redo: true },
        disabled: false,
        locked: false,
        insideTable: false,
        ...props,
    };
}

function button(element: HTMLElement, label: string): HTMLButtonElement {
    return element.querySelector(
        `.erag-toolbar__button[aria-label="${label}"]`,
    ) as HTMLButtonElement;
}

function select(element: HTMLElement, label: string): HTMLSelectElement {
    return element.querySelector(`select[aria-label="${label}"]`) as HTMLSelectElement;
}

function popover(element: HTMLElement): HTMLElement | null {
    return element.querySelector('.erag-toolbar__popover');
}

async function click(element: HTMLElement, label: string): Promise<void> {
    button(element, label).click();
    await nextTick();
}

function buttonLabels(element: HTMLElement): string[] {
    return [...element.querySelectorAll('.erag-toolbar__group .erag-toolbar__button')].map(
        (item) => item.getAttribute('aria-label') ?? '',
    );
}

describe('EditorToolbar', () => {
    it('renders the default toolbar groups', async () => {
        const { element } = await mountComponent(EditorToolbar, base());
        expect(element.querySelector('[role="toolbar"]')?.getAttribute('aria-label')).toBe(
            'Text formatting toolbar',
        );
        expect(element.querySelectorAll('.erag-toolbar__group').length).toBeGreaterThan(5);
        expect(buttonLabels(element)).toEqual(
            expect.arrayContaining(['Undo', 'Bold', 'Insert link']),
        );
        expect(buttonLabels(element)).not.toContain('More');
        expect(select(element, 'Blocks')).not.toBeNull();
    });

    it('renders a custom toolbar string', async () => {
        const { element } = await mountComponent(
            EditorToolbar,
            base({ toolbar: 'bold italic | link unknown' }),
        );
        expect(buttonLabels(element)).toEqual(['Bold', 'Italic', 'Insert link']);
        expect(element.querySelectorAll('.erag-toolbar__group')).toHaveLength(2);
    });

    it('renders custom toolbar groups', async () => {
        const { element } = await mountComponent(
            EditorToolbar,
            base({ toolbar: [{ name: 'marks', items: ['underline'] }] }),
        );
        expect(buttonLabels(element)).toEqual(['Underline']);
    });

    it('drops buttons whose plugin is off', async () => {
        const { element } = await mountComponent(
            EditorToolbar,
            base({
                toolbar: 'bold link table',
                config: normalizeEditorConfig({ plugins: ['formatting'] }),
            }),
        );
        expect(buttonLabels(element)).toEqual(['Bold']);
    });

    it('emits commands for command buttons', async () => {
        const { element, emitted } = await mountComponent(EditorToolbar, base());
        await click(element, 'Bold');
        await click(element, 'Undo');
        expect(emitted.command).toEqual([['bold'], ['undo']]);
    });

    it('emits dialogs for dialog buttons', async () => {
        const { element, emitted } = await mountComponent(EditorToolbar, base());
        await click(element, 'Insert link');
        await click(element, 'Source code');
        expect(emitted.dialog).toEqual([['link'], ['source']]);
    });

    it('shows active and available state', async () => {
        const { element } = await mountComponent(
            EditorToolbar,
            base({ activeCommands: { bold: true }, availableCommands: { undo: true } }),
        );
        expect(button(element, 'Bold').getAttribute('aria-pressed')).toBe('true');
        expect(button(element, 'Italic').getAttribute('aria-pressed')).toBe('false');
        expect(button(element, 'Undo').classList.contains('erag-is-available')).toBe(true);
    });

    it('disables undo and redo when there is nothing to undo or redo', async () => {
        const { element } = await mountComponent(EditorToolbar, base({ availableCommands: {} }));
        expect(button(element, 'Undo').disabled).toBe(true);
        expect(button(element, 'Redo').disabled).toBe(true);
        expect(button(element, 'Bold').disabled).toBe(false);
    });

    it('keeps only read-only actions when locked', async () => {
        const { element } = await mountComponent(
            EditorToolbar,
            base({ locked: true, activeCommands: { bold: true } }),
        );
        expect(button(element, 'Bold').disabled).toBe(true);
        expect(button(element, 'Bold').getAttribute('aria-pressed')).toBe('false');
        expect(select(element, 'Blocks').disabled).toBe(true);
        expect(button(element, 'Preview').disabled).toBe(false);
        expect(button(element, 'Fullscreen').disabled).toBe(false);
    });

    it('disables everything when disabled', async () => {
        const { element, emitted } = await mountComponent(EditorToolbar, base({ disabled: true }));
        const buttons = [...element.querySelectorAll<HTMLButtonElement>('.erag-toolbar__button')];
        expect(buttons.every((item) => item.disabled)).toBe(true);
        button(element, 'Bold').click();
        expect(emitted.command).toBeUndefined();
    });

    it('emits block, font family and font size changes', async () => {
        const { element, emitted } = await mountComponent(EditorToolbar, base());
        const blocks = select(element, 'Blocks');
        blocks.dispatchEvent(new Event('mousedown'));
        blocks.value = 'h2';
        blocks.dispatchEvent(new Event('change'));
        const size = select(element, 'Font size');
        size.value = '24pt';
        size.dispatchEvent(new Event('change'));
        const family = select(element, 'Font family');
        const firstFamily = family.options[1]?.value ?? '';
        family.value = firstFamily;
        family.dispatchEvent(new Event('change'));
        expect(emitted.command).toEqual([
            ['saveSelection'],
            ['formatBlock', 'h2'],
            ['fontsize', '24pt'],
            ['fontfamily', firstFamily],
        ]);
    });

    it('lists the configured select options', async () => {
        const { element } = await mountComponent(
            EditorToolbar,
            base({
                toolbar: 'fontsize',
                config: normalizeEditorConfig({
                    fontSizeFormats: [{ label: 'Big', value: '30px' }],
                }),
            }),
        );
        const options = [...select(element, 'Font size').options].map((option) => option.text);
        expect(options).toEqual(['Font size', 'Big']);
    });

    it('opens the text color palette and emits the color', async () => {
        const { element, emitted } = await mountComponent(EditorToolbar, base());
        await click(element, 'Text color');
        expect(popover(element)?.querySelector('[aria-label="Text color"]')).not.toBeNull();
        (popover(element)?.querySelector('.erag-color-palette__swatch') as HTMLElement).click();
        await nextTick();
        expect(emitted.command?.[0]?.[0]).toBe('forecolor');
        expect(popover(element)).toBeNull();
    });

    it('maps removing a color to the default color', async () => {
        const { element, emitted } = await mountComponent(EditorToolbar, base());
        await click(element, 'Text color');
        (popover(element)?.querySelector('.erag-color-palette__remove') as HTMLElement).click();
        await nextTick();
        await click(element, 'Background color');
        (popover(element)?.querySelector('.erag-color-palette__remove') as HTMLElement).click();
        expect(emitted.command).toEqual([
            ['forecolor', '#000000'],
            ['backcolor', 'transparent'],
        ]);
    });

    it('toggles a popover closed from its own button', async () => {
        const { element } = await mountComponent(EditorToolbar, base());
        await click(element, 'Background color');
        expect(popover(element)).not.toBeNull();
        await click(element, 'Background color');
        expect(popover(element)).toBeNull();
    });

    it('changes case from the case menu and remembers the choice', async () => {
        const { element, emitted } = await mountComponent(EditorToolbar, base());
        await click(element, 'Change case');
        expect(button(element, 'Change case').classList.contains('erag-is-active')).toBe(true);
        (popover(element)?.querySelector('[data-erag-case="uppercase"]') as HTMLElement).click();
        await nextTick();
        expect(emitted.command).toEqual([['changeCase', 'uppercase']]);
        expect(popover(element)).toBeNull();
        await click(element, 'Change case');
        expect(
            popover(element)
                ?.querySelector('[data-erag-case="uppercase"]')
                ?.getAttribute('aria-checked'),
        ).toBe('true');
    });

    it('sets line height from the line height menu', async () => {
        const { element, emitted } = await mountComponent(EditorToolbar, base());
        await click(element, 'Line height');
        (popover(element)?.querySelector('[data-erag-line-height="1.5"]') as HTMLElement).click();
        await nextTick();
        expect(emitted.command).toEqual([['lineheight', '1.5']]);
        await click(element, 'Line height');
        expect(
            popover(element)
                ?.querySelector('[data-erag-line-height="1.5"]')
                ?.getAttribute('aria-checked'),
        ).toBe('true');
    });

    it('aligns from the alignment menu, checking the active alignment', async () => {
        const { element, emitted } = await mountComponent(
            EditorToolbar,
            base({ activeCommands: { alignright: true } }),
        );
        await click(element, 'Alignment');
        expect(
            popover(element)
                ?.querySelector('[data-erag-alignment="alignright"]')
                ?.getAttribute('aria-checked'),
        ).toBe('true');
        (
            popover(element)?.querySelector('[data-erag-alignment="aligncenter"]') as HTMLElement
        ).click();
        await nextTick();
        expect(emitted.command).toEqual([['aligncenter']]);
    });

    it('chooses a list style from the list menu', async () => {
        const { element, emitted } = await mountComponent(
            EditorToolbar,
            base({ activeCommands: { numlist: true } }),
        );
        expect(button(element, 'Numbered list').classList.contains('erag-is-active')).toBe(true);
        await click(element, 'Numbered list');
        (popover(element)?.querySelector('[aria-label="Upper roman"]') as HTMLElement).click();
        await nextTick();
        expect(emitted.command).toEqual([['numlist', 'upper-roman']]);
        await click(element, 'Numbered list');
        expect(
            popover(element)
                ?.querySelector('[aria-label="Upper roman"]')
                ?.getAttribute('aria-checked'),
        ).toBe('true');
    });

    it('closes a popover on Escape and on a pointerdown outside', async () => {
        const { element } = await mountComponent(EditorToolbar, base());
        await click(element, 'Change case');
        await nextTick();
        (document.activeElement as HTMLElement).dispatchEvent(
            new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }),
        );
        await nextTick();
        expect(popover(element)).toBeNull();
        await click(element, 'Line height');
        document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
        await nextTick();
        expect(popover(element)).toBeNull();
    });

    it('renders the start and end slots', async () => {
        const { element } = await mountComponent(EditorToolbar, base({ toolbar: 'bold' }), {
            start: () => h('i', 'S'),
            end: () => h('b', 'E'),
        });
        expect(element.querySelector('[data-erag-toolbar-start]')?.innerHTML).toBe('<i>S</i>');
        expect(element.querySelector('[data-erag-toolbar-end]')?.innerHTML).toBe('<b>E</b>');
    });

    it('renders no slot wrappers without slots', async () => {
        const { element } = await mountComponent(EditorToolbar, base({ toolbar: 'bold' }));
        expect(element.querySelector('[data-erag-toolbar-start]')).toBeNull();
        expect(element.querySelector('[data-erag-toolbar-end]')).toBeNull();
    });
});
