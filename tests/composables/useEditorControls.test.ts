import { describe, expect, it, vi } from 'vitest';
import { computed, shallowRef } from 'vue';
import { useEditorControls } from '../../src/composables/useEditorControls';
import type { EditorSelectionState } from '../../src/types';

function setup(state: Partial<EditorSelectionState> = {}) {
    const selection = shallowRef<EditorSelectionState>({
        path: 'p',
        commands: {},
        insideTable: false,
        formats: { blocks: 'p', fontfamily: '', fontsize: '' },
        ...state,
    });
    const available = shallowRef<Record<string, boolean>>({ undo: false, redo: false });
    const locked = shallowRef(false);
    const runCommand = vi.fn();
    const openDialog = vi.fn();
    const controls = useEditorControls({
        selection,
        activeCommands: computed(() => selection.value.commands),
        availableCommands: computed(() => available.value),
        locked: computed(() => locked.value),
        runCommand,
        openDialog,
    });
    return { controls, selection, available, locked, runCommand, openDialog };
}

describe('useEditorControls', () => {
    it('passes commands and dialogs to the editor', () => {
        const { controls, runCommand, openDialog } = setup();

        controls.runCommand('formatBlock', 'h2');
        controls.openDialog('link');

        expect(runCommand).toHaveBeenCalledWith('formatBlock', 'h2');
        expect(openDialog).toHaveBeenCalledWith('link');
    });

    it('reports on/off commands at the caret', () => {
        const { controls } = setup({ commands: { bold: true, italic: false } });

        expect(controls.isActive('bold')).toBe(true);
        expect(controls.isActive('italic')).toBe(false);
        expect(controls.isActive('hr')).toBe(false);
    });

    it('compares the value for blocks, fonts and font sizes', () => {
        const { controls } = setup({
            formats: { blocks: 'h2', fontfamily: 'Georgia', fontsize: '18px' },
        });

        expect(controls.isActive('formatBlock', 'h2')).toBe(true);
        expect(controls.isActive('formatBlock', 'p')).toBe(false);
        expect(controls.isActive('fontfamily', 'Georgia')).toBe(true);
        expect(controls.isActive('fontsize', '18px')).toBe(true);
        expect(controls.isActive('formatBlock')).toBe(false);
    });

    it('does not report a format as active when neither side has a value', () => {
        const { controls } = setup();

        expect(controls.isActive('fontfamily', '')).toBe(false);
    });

    it('follows the history for undo and redo', () => {
        const { controls, available } = setup();
        expect(controls.canRun('undo')).toBe(false);

        available.value = { undo: true, redo: false };

        expect(controls.canRun('undo')).toBe(true);
        expect(controls.canRun('redo')).toBe(false);
    });

    it('allows table commands only inside a table', () => {
        const { controls, selection } = setup();
        expect(controls.canRun('rowAfter')).toBe(false);

        selection.value = { ...selection.value, insideTable: true };

        expect(controls.canRun('rowAfter')).toBe(true);
    });

    it('allows only read-only commands while the editor is locked', () => {
        const { controls, locked } = setup();
        locked.value = true;

        expect(controls.canRun('bold')).toBe(false);
        expect(controls.canRun('copy')).toBe(true);
        expect(controls.canRun('print')).toBe(true);
    });

    it('returns a copy of the formats at the caret', () => {
        const { controls, selection } = setup();

        controls.getFormats().blocks = 'h1';

        expect(selection.value.formats.blocks).toBe('p');
    });
});
