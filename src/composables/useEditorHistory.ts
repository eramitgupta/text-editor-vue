import { computed, shallowRef, type Ref } from 'vue';
import { restoreSelectionPath, selectionPath, type SelectionPath } from '../utils/selection';

interface HistoryEntry {
    html: string;
    /** Where the caret was the last time this state was on screen. */
    selection: SelectionPath | null;
}

interface EditorHistoryOptions {
    root: Ref<HTMLElement | null>;
    /** Puts a stored state back into the editor. */
    write: (html: string) => void;
    /** Runs after Undo/Redo has put a state back. */
    changed: () => void;
}

const HISTORY_LIMIT = 100;
/** Keystrokes closer together than this become one undo step. */
const TYPING_MERGE_MS = 1000;
const TYPING_INPUT =
    /^(insertText|insertReplacementText|insertCompositionText|delete(Content|Word|SoftLine|HardLine))/;

/**
 * The editor's own undo history. Commands, dialogs and inserts change the DOM
 * directly, which the browser's undo stack does not record, so every change is
 * stored here as an HTML snapshot and Undo/Redo put snapshots back.
 */
export function useEditorHistory({ root, write, changed }: EditorHistoryOptions) {
    const entries = shallowRef<HistoryEntry[]>([]);
    const index = shallowRef(-1);
    let lastTypingAt = 0;
    let restoring = false;
    let batching = 0;
    const canUndo = computed(() => index.value > 0);
    const canRedo = computed(() => index.value < entries.value.length - 1);

    function capture(html: string): HistoryEntry {
        return { html, selection: root.value ? selectionPath(root.value) : null };
    }

    function reset(html: string): void {
        entries.value = [capture(html)];
        index.value = 0;
        lastTypingAt = 0;
    }

    function record(html: string, event?: InputEvent): void {
        const current = entries.value[index.value];
        // Writing a snapshot back runs it through the sanitizer, which can
        // reformat it (style spacing). That is the same state, not a new step.
        if (restoring && current) current.html = html;
        if (restoring || batching > 0 || current?.html === html) return;
        const typing = Boolean(event && TYPING_INPUT.test(event.inputType));
        const now = Date.now();
        const merge = typing && index.value > 0 && now - lastTypingAt < TYPING_MERGE_MS;
        lastTypingAt = typing ? now : 0;
        const kept = entries.value.slice(0, merge ? index.value : index.value + 1);
        entries.value = [...kept, capture(html)].slice(-HISTORY_LIMIT);
        index.value = entries.value.length - 1;
    }

    function rememberSelection(): void {
        const current = entries.value[index.value];
        const path = root.value ? selectionPath(root.value) : null;
        if (current && path) current.selection = path;
    }

    function move(offset: number): boolean {
        const entry = entries.value[index.value + offset];
        if (!entry || !root.value) return false;
        index.value += offset;
        lastTypingAt = 0;
        restoring = true;
        try {
            write(entry.html);
            root.value.focus({ preventScroll: true });
            restoreSelectionPath(root.value, entry.selection);
            changed();
        } finally {
            restoring = false;
        }
        return true;
    }

    /**
     * Runs a command as one undo step. Native commands fire input events
     * part-way through (a list before its empty paragraphs are cleaned up),
     * so records are held until the caller records the finished state.
     */
    function batch<T>(run: () => T): T {
        batching += 1;
        try {
            return run();
        } finally {
            batching -= 1;
        }
    }

    /** The browser's own undo stack misses most edits, so its Undo/Redo goes through this history. */
    function handleBeforeInput(event: InputEvent): void {
        if (event.inputType !== 'historyUndo' && event.inputType !== 'historyRedo') return;
        event.preventDefault();
        move(event.inputType === 'historyUndo' ? -1 : 1);
    }

    return {
        canUndo,
        canRedo,
        reset,
        record,
        rememberSelection,
        batch,
        handleBeforeInput,
        undo: () => move(-1),
        redo: () => move(1),
    };
}
