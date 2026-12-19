import { isAlignmentActive, isListActive, isMarkActive, toggleList } from '../core';
import { ALIGNMENT_COMMANDS, MARK_COMMANDS } from '../constants/editorCommands';
import { executeClipboardCommand } from './clipboardCommands';
import { insertChecklist, isChecklistActive } from './checklistCommands';
import { executeFormatCommand } from './formatCommands';
import { setListStyle } from './listCommands';
import { insertAtSelection } from '../utils/html';
import { executeTableCommand } from './tableCommands';
import { printEditorContent } from './printCommands';

const TABLE_COMMANDS = new Set([
    'deleteTable',
    'cellProperties',
    'mergeCells',
    'splitCell',
    'rowBefore',
    'rowAfter',
    'deleteRow',
    'columnBefore',
    'columnAfter',
    'deleteColumn',
]);
export function executeEditorCommand(root: HTMLElement, id: string, value?: string): boolean {
    if (TABLE_COMMANDS.has(id)) return executeTableCommand(root, id);
    if (id === 'checklist') return insertChecklist(root);
    if (id === 'bullist' || id === 'numlist') {
        const type = id === 'bullist' ? 'ul' : 'ol';
        root.focus({ preventScroll: true });
        return value === undefined ? toggleList(root, type) : setListStyle(root, type, value);
    }
    if (id === 'hr') return insertAtSelection(root, '<hr><p><br></p>');
    if (id === 'anchor')
        return insertAtSelection(
            root,
            `<a id="${globalThis.crypto?.randomUUID?.() ?? Date.now()}" name="anchor"></a>`,
        );
    if (id === 'print') return printEditorContent(root);
    return executeFormatCommand(root, id, value);
}
export async function executeAsyncEditorCommand(root: HTMLElement, id: string): Promise<boolean> {
    return ['cut', 'copy', 'paste', 'pasteText'].includes(id)
        ? executeClipboardCommand(root, id as 'cut' | 'copy' | 'paste' | 'pasteText')
        : false;
}
/** Whether a toolbar command is on for the current selection, read from the content itself. */
export function isEditorCommandActive(root: HTMLElement, id: string): boolean {
    const mark = MARK_COMMANDS[id];
    if (mark) return isMarkActive(root, mark);
    const alignment = ALIGNMENT_COMMANDS[id];
    if (alignment) return isAlignmentActive(root, alignment);
    if (id === 'bullist') return isListActive(root, 'ul');
    if (id === 'numlist') return isListActive(root, 'ol');
    if (id === 'checklist') return isChecklistActive();
    return false;
}
export function isTableCommand(id: string): boolean {
    return TABLE_COMMANDS.has(id);
}
