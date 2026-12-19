import { describe, expect, it } from 'vitest';
import EditorDialogs from '../../src/components/EditorDialogs.vue';
import type { EditorDialogName } from '../../src/types';
import { normalizeEditorConfig } from '../../src/utils/config';
import { mountComponent } from '../helpers/component';

const counts = { words: 1, charactersWithoutSpaces: 2, characters: 3 };

function base(props: Record<string, unknown> = {}): Record<string, unknown> {
    const root = document.createElement('div');
    root.innerHTML = '<p>text</p>';
    document.body.append(root);
    return {
        dialog: null,
        dialogMode: null,
        config: normalizeEditorConfig({
            templates: { items: [{ id: 't', label: 'Tpl', content: '<p>T</p>' }] },
            tableGridSize: 3,
            sourceCodeEditable: true,
        }),
        linkInitial: { url: '', text: '', title: '', target: '_self' },
        html: '<p>source</p>',
        previewHtml: '<p>preview</p>',
        sourceCodeEditable: true,
        root,
        wordCountData: { document: counts, selection: counts },
        cellPropertiesInitial: {
            target: 'cell',
            cellType: 'td',
            scope: '',
            horizontalAlign: '',
            verticalAlign: '',
        },
        tablePropertiesInitial: {
            width: '',
            cellPadding: '',
            borderWidth: '',
            borderStyle: 'solid',
            borderColor: '#000000',
            backgroundColor: '#ffffff',
            alignment: 'left',
        },
        ...props,
    };
}

function dialogs(): HTMLElement[] {
    return [...document.body.querySelectorAll<HTMLElement>('[role="dialog"]')];
}

function button(label: string): HTMLButtonElement | undefined {
    return [...(dialogs()[0]?.querySelectorAll('button') ?? [])].find(
        (item) => item.textContent?.trim() === label,
    );
}

describe('EditorDialogs', () => {
    it('renders nothing without an open dialog', async () => {
        await mountComponent(EditorDialogs, base());
        expect(dialogs()).toHaveLength(0);
    });

    it.each<[EditorDialogName, string]>([
        ['link', 'Insert/edit link'],
        ['media', 'Insert media'],
        ['table', 'Insert table'],
        ['special-character', 'Special Character'],
        ['emoji', 'Emojis'],
        ['source', 'Source code'],
        ['preview', 'Preview'],
        ['find-replace', 'Find and replace'],
        ['shortcuts', 'Shortcuts'],
        ['about', 'About'],
        ['word-count', 'Word Count'],
        ['table-properties', 'Table properties'],
        ['cell-properties', 'Cell properties'],
        ['templates', 'Templates'],
    ])('opens the %s dialog', async (dialog, title) => {
        const { emitted } = await mountComponent(EditorDialogs, base({ dialog }));
        expect(dialogs().map((item) => item.getAttribute('aria-label'))).toEqual([title]);
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
        expect(emitted.close).toHaveLength(1);
    });

    it('does not open find and replace without an editor root', async () => {
        await mountComponent(EditorDialogs, base({ dialog: 'find-replace', root: null }));
        expect(dialogs()).toHaveLength(0);
    });

    it('opens the color dialog for the color mode', async () => {
        const { emitted } = await mountComponent(EditorDialogs, base({ dialogMode: 'backcolor' }));
        expect(dialogs()[0]?.getAttribute('aria-label')).toBe('Background color');
        (dialogs()[0]?.querySelector('.erag-color-palette__swatch') as HTMLButtonElement).click();
        expect(emitted.selectColor?.[0]?.[0]).toMatch(/^#/);
    });

    it('passes the link and offers Unlink for an existing link', async () => {
        const { emitted } = await mountComponent(
            EditorDialogs,
            base({
                dialog: 'link',
                linkInitial: { url: 'https://a.test', text: 'A', title: '', target: '_self' },
            }),
        );
        button('Save')?.click();
        button('Unlink')?.click();
        expect(emitted.saveLink?.[0]?.[0]).toMatchObject({ url: 'https://a.test', text: 'A' });
        expect(emitted.unlink).toHaveLength(1);
    });

    it('forwards the table size', async () => {
        const { emitted } = await mountComponent(EditorDialogs, base({ dialog: 'table' }));
        const cells = dialogs()[0]?.querySelectorAll<HTMLButtonElement>('.erag-table-grid__cell');
        expect(cells).toHaveLength(9);
        cells?.[5]?.click();
        expect(emitted.saveTable).toEqual([[2, 3]]);
    });

    it('forwards characters and emojis as selectCharacter', async () => {
        const characters = await mountComponent(
            EditorDialogs,
            base({ dialog: 'special-character' }),
        );
        (dialogs()[0]?.querySelector('.erag-character-dialog__symbol') as HTMLElement).click();
        characters.unmount();
        const emojis = await mountComponent(EditorDialogs, base({ dialog: 'emoji' }));
        (dialogs()[0]?.querySelector('.erag-emoji-dialog__emoji') as HTMLElement).click();
        expect(characters.emitted.selectCharacter).toHaveLength(1);
        expect(emojis.emitted.selectCharacter).toHaveLength(1);
    });

    it('shows the html in the source dialog and forwards saves', async () => {
        const { emitted } = await mountComponent(EditorDialogs, base({ dialog: 'source' }));
        expect(dialogs()[0]?.querySelector('textarea')?.value).toBe('<p>source</p>');
        button('Apply')?.click();
        expect(emitted.saveSource).toEqual([['<p>source</p>']]);
    });

    it('makes the source read-only when not editable', async () => {
        await mountComponent(EditorDialogs, base({ dialog: 'source', sourceCodeEditable: false }));
        expect(dialogs()[0]?.querySelector('textarea')?.readOnly).toBe(true);
    });

    it('shows the preview html', async () => {
        await mountComponent(EditorDialogs, base({ dialog: 'preview' }));
        expect(dialogs()[0]?.querySelector('.erag-preview')?.innerHTML).toBe('<p>preview</p>');
    });

    it('shows the word counts', async () => {
        await mountComponent(EditorDialogs, base({ dialog: 'word-count' }));
        expect(dialogs()[0]?.querySelector('.erag-word-count__value')?.textContent).toBe('1');
    });

    it('forwards table and cell property saves', async () => {
        const table = await mountComponent(EditorDialogs, base({ dialog: 'table-properties' }));
        button('Apply')?.click();
        table.unmount();
        const cell = await mountComponent(EditorDialogs, base({ dialog: 'cell-properties' }));
        button('Apply')?.click();
        expect(table.emitted.saveTableProperties?.[0]?.[0]).toMatchObject({ borderStyle: 'solid' });
        expect(cell.emitted.saveCellProperties?.[0]?.[0]).toMatchObject({ cellType: 'td' });
    });

    it('forwards the inserted template', async () => {
        const { emitted } = await mountComponent(EditorDialogs, base({ dialog: 'templates' }));
        button('Insert')?.click();
        expect(emitted.insertTemplate?.[0]?.[0]).toMatchObject({ id: 't' });
    });

    it('forwards find and replace changes', async () => {
        const { emitted } = await mountComponent(EditorDialogs, base({ dialog: 'find-replace' }));
        const find = dialogs()[0]?.querySelector('input') as HTMLInputElement;
        find.value = 'text';
        find.dispatchEvent(new Event('input'));
        button('Replace all')?.click();
        expect(emitted.changed).toHaveLength(1);
    });

    it('forwards a saved media item', async () => {
        const { emitted } = await mountComponent(EditorDialogs, base({ dialog: 'media' }));
        const inputs = dialogs()[0]?.querySelectorAll('input');
        const source = inputs?.[0] as HTMLInputElement;
        source.value = 'https://cdn.test/a.mp4';
        source.dispatchEvent(new Event('input'));
        button('Save')?.click();
        expect(emitted.saveMedia?.[0]?.[0]).toMatchObject({ src: 'https://cdn.test/a.mp4' });
    });
});
