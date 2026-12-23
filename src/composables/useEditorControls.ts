import type { ComputedRef, Ref } from 'vue';
import { isTableCommand } from '../commands/commandRegistry';
import { READ_ONLY_COMMANDS } from '../constants/editorCommands';
import type {
    EditorCommandName,
    EditorControls,
    EditorSelectionFormats,
    EditorSelectionState,
} from '../types';

interface EditorControlsOptions {
    selection: Readonly<Ref<EditorSelectionState>>;
    activeCommands: ComputedRef<Record<string, boolean>>;
    availableCommands: ComputedRef<Record<string, boolean>>;
    locked: ComputedRef<boolean>;
    runCommand: (id: string, value?: string) => void;
    openDialog: (name: string) => void;
}

/** Commands whose state is a value at the caret, not on or off. */
const FORMAT_BY_COMMAND: Partial<Record<EditorCommandName, keyof EditorSelectionFormats>> = {
    formatBlock: 'blocks',
    fontfamily: 'fontfamily',
    fontsize: 'fontsize',
};

/** What a custom interface needs to drive the editor. Reads are reactive inside a template. */
export function useEditorControls(options: EditorControlsOptions): EditorControls {
    function isActive(command: EditorCommandName, value?: string): boolean {
        const format = FORMAT_BY_COMMAND[command];
        if (format) return Boolean(value) && options.selection.value.formats[format] === value;
        return Boolean(options.activeCommands.value[command]);
    }

    function canRun(command: EditorCommandName): boolean {
        if (options.locked.value && !READ_ONLY_COMMANDS.has(command)) return false;
        if (isTableCommand(command)) return options.selection.value.insideTable;
        return options.availableCommands.value[command] ?? true;
    }

    return {
        runCommand: (command, value) => options.runCommand(command, value),
        openDialog: (dialog) => options.openDialog(dialog),
        isActive,
        canRun,
        getFormats: () => ({ ...options.selection.value.formats }),
    };
}
