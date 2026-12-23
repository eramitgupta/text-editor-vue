import type { ComputedRef } from 'vue';
import type { EditorControls, EditorInstance } from '../types';
import { insertText as insertPlainText } from '../core/insert';
import { insertAtSelection } from '../utils/html';
import type { useEditor } from './useEditor';
import type { useEditorSelection } from './useEditorSelection';
import type { useInlineImageUpload } from './useInlineImageUpload';

interface EditorInstanceOptions {
    editor: ReturnType<typeof useEditor>;
    selection: ReturnType<typeof useEditorSelection>;
    inlineImageUpload: ReturnType<typeof useInlineImageUpload>;
    locked: ComputedRef<boolean>;
    syncInput: () => void;
    controls: EditorControls;
}

export function useEditorInstance(options: EditorInstanceOptions): EditorInstance {
    function focus(): void {
        options.editor.root.value?.focus();
    }

    function setHtml(value: string): void {
        options.inlineImageUpload.discard();
        options.editor.setHtml(value, false);
        options.syncInput();
    }

    function insertHtml(value: string): void {
        if (!options.editor.root.value || options.locked.value) return;
        options.selection.restore();
        insertAtSelection(options.editor.root.value, options.editor.clean(value));
        options.syncInput();
    }

    /** Inserts plain text as is, so leading and trailing spaces are kept. */
    function insertText(value: string): void {
        if (!options.editor.root.value || options.locked.value) return;
        options.selection.restore();
        insertPlainText(options.editor.root.value, value);
        options.syncInput();
    }

    function selectAll(): void {
        focus();
        const root = options.editor.root.value;
        if (root) root.ownerDocument.getSelection()?.selectAllChildren(root);
        options.selection.update();
    }

    return {
        ...options.controls,
        focus,
        blur: () => options.editor.root.value?.blur(),
        getHtml: options.editor.sync,
        setHtml,
        getText: options.editor.getText,
        clear: () => setHtml(''),
        insertHtml,
        insertText,
        selectAll,
        undo: () => options.controls.runCommand('undo'),
        redo: () => options.controls.runCommand('redo'),
        openSourceCode: () => options.controls.openDialog('source'),
        openPreview: () => options.controls.openDialog('preview'),
        getRootElement: () => options.editor.root.value,
    };
}
