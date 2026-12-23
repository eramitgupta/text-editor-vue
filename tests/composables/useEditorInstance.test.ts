import { describe, expect, it, vi } from 'vitest';
import { computed, defineComponent, h, shallowRef } from 'vue';
import { useEditor } from '../../src/composables/useEditor';
import { useEditorInstance } from '../../src/composables/useEditorInstance';
import { useEditorSelection } from '../../src/composables/useEditorSelection';
import { normalizeEditorConfig } from '../../src/utils/config';
import { mountComponent } from '../helpers/component';
import { caretAt, mount, selectedText } from '../helpers/editor';

async function setup(html = '<p>hello</p>') {
    const editor = useEditor(
        computed(() => normalizeEditorConfig({})),
        html,
    );
    const root = mount('');
    editor.connect(root);
    let created: ReturnType<typeof useEditorSelection> | undefined;
    await mountComponent(
        defineComponent({
            setup() {
                created = useEditorSelection(editor.root);
                return () => h('div');
            },
        }),
    );
    const selection = created as ReturnType<typeof useEditorSelection>;
    const locked = shallowRef(false);
    const discard = vi.fn();
    const syncInput = vi.fn();
    const runCommand = vi.fn();
    const openDialog = vi.fn();
    const instance = useEditorInstance({
        editor,
        selection,
        inlineImageUpload: { discard } as never,
        locked: computed(() => locked.value),
        syncInput,
        controls: {
            runCommand,
            openDialog,
            isActive: () => false,
            canRun: () => true,
            getFormats: () => ({ blocks: '', fontfamily: '', fontsize: '' }),
        },
    });
    return {
        instance,
        editor,
        selection,
        root,
        locked,
        discard,
        syncInput,
        runCommand,
        openDialog,
    };
}

describe('useEditorInstance', () => {
    it('reads the current HTML and text', async () => {
        const { instance, root } = await setup('<p>hello</p>');
        root.innerHTML = '<p>changed text</p>';

        expect(instance.getHtml()).toBe('<p>changed text</p>');
        expect(instance.getText()).toBe('changed text');
        expect(instance.getRootElement()).toBe(root);
    });

    it('replaces the content with sanitized HTML and syncs it', async () => {
        const { instance, root, discard, syncInput } = await setup();

        instance.setHtml('<p>new<script>x()</script></p>');

        expect(root.innerHTML).toBe('<p>new</p>');
        expect(discard).toHaveBeenCalledTimes(1);
        expect(syncInput).toHaveBeenCalledTimes(1);
    });

    it('clears the content', async () => {
        const { instance, root, syncInput } = await setup();

        instance.clear();

        expect(root.innerHTML).toBe('');
        expect(syncInput).toHaveBeenCalled();
    });

    it('inserts sanitized HTML at the saved selection', async () => {
        const { instance, root, selection, syncInput } = await setup('<p>hello</p>');
        caretAt(root.querySelector('p')?.firstChild as Text, 2);
        selection.save();
        document.getSelection()?.removeAllRanges();

        instance.insertHtml('<em onclick="x()">X</em>');

        expect(root.innerHTML).toBe('<p>he<em>X</em>llo</p>');
        expect(syncInput).toHaveBeenCalledTimes(1);
    });

    it('inserts text as escaped text', async () => {
        const { instance, root, selection } = await setup('<p>hello</p>');
        caretAt(root.querySelector('p')?.firstChild as Text, 5);
        selection.save();

        instance.insertText('<b>&</b>');

        expect(root.innerHTML).toBe('<p>hello&lt;b&gt;&amp;&lt;/b&gt;</p>');
    });

    it('keeps leading and trailing spaces of inserted text', async () => {
        const { instance, root, selection } = await setup('<p>hello</p>');
        caretAt(root.querySelector('p')?.firstChild as Text, 5);
        selection.save();

        instance.insertText(' world ');

        expect(root.textContent).toBe('hello world ');
    });

    it('does not insert while locked', async () => {
        const { instance, root, locked, syncInput } = await setup('<p>hello</p>');
        locked.value = true;

        instance.insertHtml('<b>x</b>');
        instance.insertText('y');

        expect(root.innerHTML).toBe('<p>hello</p>');
        expect(syncInput).not.toHaveBeenCalled();
    });

    it('selects all of the content', async () => {
        const { instance } = await setup('<p>one</p><p>two</p>');

        instance.selectAll();

        expect(selectedText()).toBe('onetwo');
        expect(document.activeElement).toBe(instance.getRootElement());
    });

    it('focuses and blurs the editor', async () => {
        const { instance, root } = await setup();

        instance.focus();
        expect(document.activeElement).toBe(root);

        instance.blur();
        expect(document.activeElement).not.toBe(root);
    });

    it('runs undo and redo through the command runner', async () => {
        const { instance, runCommand } = await setup();

        instance.undo();
        instance.redo();

        expect(runCommand.mock.calls).toEqual([['undo'], ['redo']]);
    });

    it('opens the source code and preview dialogs', async () => {
        const { instance, openDialog } = await setup();

        instance.openSourceCode();
        instance.openPreview();

        expect(openDialog.mock.calls).toEqual([['source'], ['preview']]);
    });

    it('does nothing when the editor element is gone', async () => {
        const { instance, editor, syncInput } = await setup();
        editor.root.value = null;

        instance.insertHtml('<b>x</b>');
        instance.focus();

        expect(instance.getRootElement()).toBeNull();
        expect(syncInput).not.toHaveBeenCalled();
    });
});
