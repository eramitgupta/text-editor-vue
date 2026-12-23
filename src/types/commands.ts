import type { ListCommand, TextAlignmentCommand } from './toolbar';

export type EditorCommandId = string;
/** Every command `runCommand()` accepts. */
export type EditorCommandName =
    | 'undo'
    | 'redo'
    | 'bold'
    | 'italic'
    | 'underline'
    | 'strikethrough'
    | 'superscript'
    | 'subscript'
    | 'inlineCode'
    | 'changeCase'
    | 'removeformat'
    | 'formatBlock'
    | 'fontfamily'
    | 'fontsize'
    | 'lineheight'
    | 'forecolor'
    | 'backcolor'
    | TextAlignmentCommand
    | ListCommand
    | 'checklist'
    | 'indent'
    | 'outdent'
    | 'hr'
    | 'anchor'
    | 'imageUpload'
    | 'dateTime'
    | 'insertMergeTag'
    | 'rowBefore'
    | 'rowAfter'
    | 'deleteRow'
    | 'columnBefore'
    | 'columnAfter'
    | 'deleteColumn'
    | 'mergeCells'
    | 'splitCell'
    | 'deleteTable'
    | 'cut'
    | 'copy'
    | 'paste'
    | 'pasteText'
    | 'selectall'
    | 'fullscreen'
    | 'print'
    | 'wordCount';

export interface CommandContext {
    root: HTMLElement;
    restoreSelection: () => boolean;
    sync: () => void;
}
export interface EditorCommand {
    id: EditorCommandId;
    execute: (context: CommandContext, value?: string) => boolean;
    isActive?: () => boolean;
    canExecute?: (root: HTMLElement) => boolean;
}
export interface ClipboardContent {
    html: string;
    text: string;
}
