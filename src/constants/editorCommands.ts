import type { Alignment, MarkName } from '../core';

/** Toolbar and menu commands that add or remove an inline mark. */
export const MARK_COMMANDS: Record<string, MarkName> = {
    bold: 'bold',
    italic: 'italic',
    underline: 'underline',
    strikethrough: 'strikethrough',
    superscript: 'superscript',
    subscript: 'subscript',
    inlineCode: 'code',
};
export const ALIGNMENT_COMMANDS: Record<string, Alignment> = {
    alignleft: 'left',
    aligncenter: 'center',
    alignright: 'right',
    alignjustify: 'justify',
};

/** Commands and dialogs that only read the content, so they stay usable in readonly mode. */
export const READ_ONLY_COMMANDS = new Set([
    'fullscreen',
    'print',
    'wordCount',
    'copy',
    'selectall',
]);
export const READ_ONLY_DIALOGS = new Set(['preview', 'source', 'shortcuts', 'about']);

export function isReadOnlyAction(item: { command?: string; dialog?: string }): boolean {
    return Boolean(
        (item.command && READ_ONLY_COMMANDS.has(item.command)) ||
        (item.dialog && READ_ONLY_DIALOGS.has(item.dialog)),
    );
}
