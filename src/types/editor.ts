import type { EditorCommandName } from './commands';
import type { EditorInit } from './config';
import type { EditorDialogName } from './dialog';
import type { MentionErrorSlotProps, MentionItemSlotProps, MentionQuerySlotProps } from './mention';

export interface EditorSlots {
    /** Your own toolbar, above the content. */
    controls(props: EditorControls): unknown;
    'toolbar-start'(): unknown;
    'toolbar-end'(): unknown;
    'menubar-end'(): unknown;
    'statusbar-start'(): unknown;
    'statusbar-end'(): unknown;
    'mention-item'(props: MentionItemSlotProps): unknown;
    'mention-loading'(props: MentionQuerySlotProps): unknown;
    'mention-empty'(props: MentionQuerySlotProps): unknown;
    'mention-error'(props: MentionErrorSlotProps): unknown;
    empty(): unknown;
}

export interface EditorProps {
    modelValue?: string;
    init?: EditorInit;
    disabled?: boolean;
    readonly?: boolean;
    id?: string;
    name?: string;
    ariaLabel?: string;
}
/** Drives the editor from a custom interface. Passed to the `controls` slot and set on the ref. */
export interface EditorControls {
    runCommand(command: EditorCommandName, value?: string): void;
    openDialog(dialog: EditorDialogName | 'forecolor' | 'backcolor'): void;
    /** Whether a command is on at the caret. Pass the value for blocks, fonts and font sizes. */
    isActive(command: EditorCommandName, value?: string): boolean;
    /** Whether a command can run now, for disabling its button. */
    canRun(command: EditorCommandName): boolean;
    /** The block, font family and font size at the caret. */
    getFormats(): EditorSelectionFormats;
}
export interface EditorInstance extends EditorControls {
    focus(): void;
    blur(): void;
    getHtml(): string;
    setHtml(value: string): void;
    getText(): string;
    clear(): void;
    insertHtml(value: string): void;
    insertText(value: string): void;
    selectAll(): void;
    undo(): void;
    redo(): void;
    openSourceCode(): void;
    openPreview(): void;
    getRootElement(): HTMLElement | null;
}
export interface EditorCounts {
    words: number;
    characters: number;
}
/** Values the toolbar dropdowns show for the caret. Empty when the caret has none. */
export interface EditorSelectionFormats {
    blocks: string;
    fontfamily: string;
    fontsize: string;
}

export interface EditorSelectionState {
    path: string;
    commands: Record<string, boolean>;
    insideTable: boolean;
    formats: EditorSelectionFormats;
}
