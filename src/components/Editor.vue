<script setup lang="ts">
import {
    computed,
    nextTick,
    onBeforeUnmount,
    onMounted,
    shallowRef,
    useTemplateRef,
    watch,
} from 'vue';
import { executeAsyncEditorCommand, executeEditorCommand } from '../commands/commandRegistry';
import {
    formatCommandForInput,
    handleBeforeInput as writeInput,
    unlink as removeLinks,
} from '../core';
import { handleChecklistKeydown } from '../commands/checklistCommands';
import {
    applyCellProperties,
    applyTableProperties,
    getCellProperties,
    getTableProperties,
    navigateTableCell,
} from '../commands/tableCommands';
import { insertLink, insertMedia, insertTable, updateLink } from '../commands/insertCommands';
import { READ_ONLY_COMMANDS, READ_ONLY_DIALOGS } from '../constants/editorCommands';
import { DIALOG_SHORTCUTS, KEYBOARD_SHORTCUTS } from '../constants/keyboardShortcuts';
import { useEditor } from '../composables/useEditor';
import { useEditorConfig } from '../composables/useEditorConfig';
import { useEditorControls } from '../composables/useEditorControls';
import { useChecklistCheckboxes } from '../composables/useChecklistCheckboxes';
import { useEditorHistory } from '../composables/useEditorHistory';
import { useEditorInstance } from '../composables/useEditorInstance';
import { useEditorPaste } from '../composables/useEditorPaste';
import { useEditorResize } from '../composables/useEditorResize';
import { useEditorSelection } from '../composables/useEditorSelection';
import { useFullscreen } from '../composables/useFullscreen';
import { useImageResize } from '../composables/useImageResize';
import { useTableInteractions } from '../composables/useTableInteractions';
import { useInlineImageUpload } from '../composables/useInlineImageUpload';
import { useLinkInitial } from '../composables/useLinkInitial';
import { useMentions } from '../composables/useMentions';
import { useMergeTags } from '../composables/useMergeTags';
import { useMergeTagSidebar } from '../composables/useMergeTagSidebar';
import { useWordCount } from '../composables/useWordCount';
import type {
    EditorDialogName,
    EditorEmits,
    EditorSlots,
    EditorTemplateItem,
    EditorProps,
    LinkValue,
    MediaValue,
    CellPropertiesValue,
    MenuItemDefinition,
} from '../types';
import { formatDateTime, mergeDateTimeFormats } from '../utils/dateTime';
import { insertAtSelection, repairHtmlStructure } from '../utils/html';
import { isSelectionInside, selectNodeContents } from '../utils/selection';
import { cssUnit } from '../utils/units';
import EditorContent from './EditorContent.vue';
import EditorDialogs from './EditorDialogs.vue';
import EditorMenuBar from './EditorMenuBar.vue';
import EditorStatusBar from './EditorStatusBar.vue';
import EditorToolbar from './EditorToolbar.vue';
import MentionDropdown from './mentions/MentionDropdown.vue';
import MentionHoverCard from './mentions/MentionHoverCard.vue';
import MergeTagDropdown from './merge-tags/MergeTagDropdown.vue';
import MergeTagSidebar from './merge-tags/MergeTagSidebar.vue';
import ImageResizeOverlay from './images/ImageResizeOverlay.vue';
import InlineImageUploadPortal from './images/InlineImageUploadPortal.vue';
import TableContextMenu, { type TableContextAction } from './tables/TableContextMenu.vue';
import TableInteractionOverlay from './tables/TableInteractionOverlay.vue';

defineOptions({ inheritAttrs: false });
const props = withDefaults(defineProps<EditorProps>(), {
    modelValue: '',
    disabled: false,
    readonly: false,
    ariaLabel: 'Rich text editor',
});
const emit = defineEmits<EditorEmits>();
defineSlots<EditorSlots>();
const config = useEditorConfig(() => props.init);
const editor = useEditor(config, props.modelValue);
const selection = useEditorSelection(editor.root);
const shell = useTemplateRef<HTMLElement>('shell');
const contentWrap = useTemplateRef<HTMLElement>('contentWrap');
const dialog = shallowRef<EditorDialogName | null>(null);
const dialogMode = shallowRef<'forecolor' | 'backcolor' | null>(null);
const lastCommitted = shallowRef(props.modelValue);
const lastPublished = shallowRef(props.modelValue);
const { toggle: toggleFullscreen } = useFullscreen(shell);
const locked = computed(() => props.disabled || props.readonly || config.value.readonly);
const sourceCodeEditable = computed(() => config.value.sourceCodeEditable && !locked.value);
const inlineImageUpload = useInlineImageUpload(editor.root, config, locked, syncInput);
const history = useEditorHistory({
    root: editor.root,
    write: (html) => editor.restoreHtml(html),
    changed: () => syncInput(),
});
const editorResize = useEditorResize(shell, config, locked, (height) => emit('resize', { height }));
const imageResizeLocked = computed(() => locked.value || !config.value.imageResize);
const imageResize = useImageResize(
    editor.root,
    contentWrap,
    imageResizeLocked,
    syncInput,
    (image) => emit('image-remove', image),
);
useChecklistCheckboxes(editor.root, locked, () => syncInput());
const tableInteractions = useTableInteractions(editor.root, contentWrap, locked, syncInput);
const menubar = computed(() => config.value.menubar);
const toolbar = computed(() => config.value.toolbar);
const statusbar = computed(() => config.value.statusbar);
const mentionConfig = computed(() => config.value.mentions);
const mergeTagConfig = computed(() => config.value.mergeTags);
const mentions = useMentions(
    { root: editor.root, config: mentionConfig, locked },
    {
        search: (event) => emit('mention-search', event),
        select: (event) => emit('mention-select', event),
        remove: (event) => emit('mention-remove', event),
        change: () => syncInput(),
    },
);
const mergeTags = useMergeTags(
    { root: editor.root, config: mergeTagConfig, locked },
    {
        select: (event) => emit('merge-tag-select', event),
        remove: (event) => emit('merge-tag-remove', event),
        change: () => syncInput(),
    },
);
const mergeTagSidebar = useMergeTagSidebar(
    { config: mergeTagConfig, disabled: computed(() => props.disabled), locked },
    {
        restoreSelection: selection.restore,
        saveSelection: selection.save,
        insert: mergeTags.insert,
    },
);
const { handlePaste, uploadError, dismissUploadError } = useEditorPaste({
    editor,
    selection,
    config,
    locked,
    emitPaste: (event) => emit('paste', event),
    emitUploadError: (event) => emit('image-upload-error', event),
    onChange: () => {
        syncInput();
        mentions.handleInput();
        mergeTags.handleInput();
    },
});
const availableCommands = computed<Record<string, boolean>>(() => ({
    undo: history.canUndo.value,
    redo: history.canRedo.value,
}));
const activeCommands = computed<Record<string, boolean>>(() => ({
    ...selection.state.value.commands,
    ...(imageResize.box.value ? imageResize.activeCommands.value : {}),
}));
const wordCountData = useWordCount(
    editor.root,
    selection.savedRange,
    computed(() => dialog.value === 'word-count'),
);
const cellPropertiesInitial = computed(() =>
    getCellProperties(editor.root.value, selection.savedRange.value),
);
const tablePropertiesInitial = computed(() =>
    getTableProperties(editor.root.value, selection.savedRange.value),
);
const shellStyle = computed(() => ({
    width: cssUnit(config.value.width),
    minHeight: cssUnit(config.value.minHeight),
    maxHeight: cssUnit(config.value.maxHeight),
    '--erag-editor-height': cssUnit(editorResize.currentHeight.value ?? config.value.height),
}));
const { initial: linkInitial, getSelectedAnchor } = useLinkInitial(
    editor.root,
    selection.savedRange,
);

watch(
    () => props.modelValue,
    (value) => {
        lastPublished.value = value;
        if (value !== editor.sync()) {
            inlineImageUpload.discard();
            editor.setHtml(value, true);
            history.reset(editor.sync());
        }
    },
);
watch(
    config,
    (value) => {
        if (editor.root.value) {
            editor.root.value.setAttribute('dir', value.direction);
            editor.updateCounts();
        }
        editorResize.reset();
    },
    { deep: true },
);

function ready(root: HTMLElement): void {
    editor.connect(root);
    selection.update();
    history.reset(editor.sync());
    emit('ready', root);
    if (config.value.autofocus && !locked.value) nextTick(() => root.focus());
}
function syncInput(event?: InputEvent): void {
    const value = editor.sync();
    if (value !== lastPublished.value) {
        lastPublished.value = value;
        emit('update:modelValue', value);
    }
    history.record(value, event);
    if (event) emit('input', event);
    selection.update();
    imageResize.refresh();
    tableInteractions.refresh();
}
function handleInput(event: InputEvent): void {
    syncInput(event);
    mentions.handleInput();
    mergeTags.handleInput();
}
/** Highlighted table cells take a background or merge as one block. */
function runOnSelectedCells(id: string, value?: string): boolean {
    if (id === 'backcolor') return tableInteractions.applyCellBackground(value ?? 'transparent');
    return id === 'mergeCells' && tableInteractions.mergeSelectedCells();
}
function restoreAndRun(id: string, value?: string): void {
    if ((locked.value && !READ_ONLY_COMMANDS.has(id)) || !editor.root.value) return;
    if (id === 'saveSelection') {
        selection.save();
        return;
    }
    if (runOnSelectedCells(id, value)) return;
    if (imageResize.executeCommand(id)) return;
    selection.restore();
    if (id === 'imageUpload') {
        void inlineImageUpload.open();
        return;
    }
    if (inlineImageUpload.isOpen.value) {
        void inlineImageUpload.close().then(() => restoreAndRun(id, value));
        return;
    }
    if (id === 'undo' || id === 'redo') return void history[id]();
    if (id === 'insertMergeTag') {
        const item = config.value.mergeTags.items.find((entry) => entry.value === value);
        if (item) mergeTags.insert(item);
        return;
    }
    if (id === 'fullscreen') {
        void toggleFullscreen();
        return;
    }
    if (id === 'dateTime') {
        const formats = mergeDateTimeFormats(config.value.dateFormats, config.value.timeFormats);
        const format = formats[Number.parseInt(value ?? '0', 10)];
        if (format) editorInstance.insertText(formatDateTime(format, new Date()));
        return;
    }
    if (id === 'wordCount') {
        dialog.value = 'word-count';
        return;
    }
    if (['cut', 'copy', 'paste', 'pasteText'].includes(id)) {
        void executeAsyncEditorCommand(editor.root.value, id).then(() => syncInput());
        return;
    }
    const root = editor.root.value;
    // Sync even when a command reports no change, so the DOM and the saved value never drift apart.
    history.batch(() => executeEditorCommand(root, id, value));
    syncInput();
}
function openDialog(name: string): void {
    if (locked.value && !READ_ONLY_DIALOGS.has(name)) return;
    if (inlineImageUpload.isOpen.value) {
        void inlineImageUpload.close().then(() => openDialog(name));
        return;
    }
    selection.save();
    if (name === 'forecolor' || name === 'backcolor') {
        dialogMode.value = name;
        return;
    }
    dialog.value = name as EditorDialogName;
}
function handleMenu(item: MenuItemDefinition): void {
    if (item.dialog) openDialog(item.dialog);
    else if (item.command) restoreAndRun(item.command, item.value);
}
function closeDialog(): void {
    dialog.value = null;
    dialogMode.value = null;
    nextTick(() => selection.restore());
}
function saveLink(value: LinkValue): void {
    if (!editor.root.value) return;
    selection.restore();
    const anchor = getSelectedAnchor();
    if (anchor) updateLink(anchor, value);
    else insertLink(editor.root.value, value, config.value.relativeUrls);
    syncInput();
    closeDialog();
}
function unlink(): void {
    if (!selectNodeContents(getSelectedAnchor())) selection.restore();
    if (editor.root.value) removeLinks(editor.root.value);
    syncInput();
    closeDialog();
}
function saveMedia(value: MediaValue): void {
    if (editor.root.value) {
        selection.restore();
        insertMedia(editor.root.value, value, config.value.relativeUrls);
        syncInput();
    }
    closeDialog();
}
function saveTable(rows: number, columns: number): void {
    if (editor.root.value) {
        selection.restore();
        insertTable(editor.root.value, rows, columns);
        syncInput();
    }
    closeDialog();
}
function saveSource(value: string): void {
    if (!sourceCodeEditable.value) {
        closeDialog();
        return;
    }
    editor.setHtml(repairHtmlStructure(editor.clean(value)), false);
    syncInput();
    closeDialog();
}
function saveTableProperties(values: Record<string, string>): void {
    if (editor.root.value) {
        selection.restore();
        const appliedBackgroundToCells = tableInteractions.applyCellBackground(
            values.backgroundColor ?? '',
            false,
        );
        applyTableProperties(editor.root.value, {
            ...values,
            backgroundColor: appliedBackgroundToCells ? '' : (values.backgroundColor ?? ''),
        });
        syncInput();
    }
    closeDialog();
}
function saveCellProperties(values: CellPropertiesValue): void {
    if (editor.root.value) {
        applyCellProperties(editor.root.value, selection.savedRange.value, values);
        syncInput();
    }
    closeDialog();
}
function insertCharacter(value: string): void {
    editorInstance.insertText(value);
    closeDialog();
}
function insertTemplate(item: EditorTemplateItem): void {
    if (!editor.root.value || locked.value) return;
    selection.restore();
    insertAtSelection(editor.root.value, editor.clean(item.content));
    syncInput();
    emit('template-insert', { item: { ...item } });
    closeDialog();
}
/** An empty colour removes the colour instead of painting the text black. */
function applyDialogColor(color: string): void {
    if (dialogMode.value) restoreAndRun(dialogMode.value, color);
    closeDialog();
}
function commandShortcut(event: KeyboardEvent): boolean {
    const prefix = event.metaKey || event.ctrlKey ? 'mod+' : '';
    const shift = event.shiftKey ? 'shift+' : '';
    const key = `${prefix}${shift}${event.key.toLowerCase()}`;
    const command = KEYBOARD_SHORTCUTS[key];
    if (!command) return false;
    event.preventDefault();
    DIALOG_SHORTCUTS.has(command) ? openDialog(command) : restoreAndRun(command);
    return true;
}
function handleKeydown(event: KeyboardEvent): void {
    emit('keydown', event);
    if (
        locked.value ||
        mentions.handleKeydown(event) ||
        mergeTags.handleKeydown(event) ||
        mentions.handleRemoval(event) ||
        mergeTags.handleRemoval(event)
    )
        return;
    if (editor.root.value && handleChecklistKeydown(editor.root.value, event)) {
        syncInput();
        return;
    }
    if (commandShortcut(event)) return;
    if (event.altKey && event.key === '0') {
        event.preventDefault();
        openDialog('shortcuts');
    }
    if (
        event.key === 'Tab' &&
        editor.root.value &&
        navigateTableCell(editor.root.value, event.shiftKey)
    )
        event.preventDefault();
}
/** Enter, and typing that needs a paragraph or a pending format, are written by the editor. */
function handleBeforeInput(event: InputEvent): void {
    history.handleBeforeInput(event);
    const root = editor.root.value;
    if (event.defaultPrevented || locked.value || !root) return;
    const command = formatCommandForInput(event);
    if (command) {
        event.preventDefault();
        restoreAndRun(command);
    } else if (writeInput(root, event)) {
        syncInput();
        mentions.handleInput();
        mergeTags.handleInput();
    }
}
function selectionChanged(): void {
    history.rememberSelection();
    selection.update();
    mentions.handleSelectionChange();
    mergeTags.handleSelectionChange();
    const current = window.getSelection();
    if (current && isSelectionInside(editor.root.value)) emit('selection-change', current);
}
function handleBlur(event: FocusEvent): void {
    emit('blur', event);
    const value = editor.sync();
    if (value !== lastCommitted.value) {
        lastCommitted.value = value;
        emit('change', value);
    }
}
function handleEditorClick(event: MouseEvent): void {
    imageResize.selectFromEvent(event);
    emit('click', event);
}
function handleTableContextAction(action: TableContextAction): void {
    tableInteractions.restoreSelection();
    selection.save();
    tableInteractions.closeContextMenu();
    if (action === 'cell-properties' || action === 'table-properties') {
        openDialog(action);
        return;
    }
    restoreAndRun(action);
    nextTick(() => tableInteractions.refresh());
}
const controls = useEditorControls({
    selection: selection.state,
    activeCommands,
    availableCommands,
    locked,
    runCommand: restoreAndRun,
    openDialog,
});
const editorInstance = useEditorInstance({
    editor,
    selection,
    inlineImageUpload,
    locked,
    syncInput,
    controls,
});
defineExpose(editorInstance);
onMounted(() => document.addEventListener('selectionchange', selectionChanged));
onBeforeUnmount(() => document.removeEventListener('selectionchange', selectionChanged));
</script>

<template>
    <div
        ref="shell"
        class="erag-editor"
        :class="{
            'erag-is-disabled': props.disabled,
            'erag-is-readonly': locked && !props.disabled,
            'erag-editor--toolbar-first': !menubar && Boolean(toolbar),
            'erag-editor--headless': config.headless,
        }"
        :style="shellStyle"
    >
        <input
            v-if="name"
            type="hidden"
            :name="name"
            :value="editor.html.value"
        />
        <EditorMenuBar
            v-if="menubar"
            :menus="menubar === true ? true : menubar"
            :plugins="config.plugins"
            :disabled="props.disabled"
            :locked="locked"
            :active-commands="activeCommands"
            :available-commands="availableCommands"
            :inside-table="selection.state.value.insideTable"
            :line-height-formats="config.lineHeightFormats"
            :date-formats="config.dateFormats"
            :time-formats="config.timeFormats"
            :merge-tags="config.mergeTags"
            :templates="config.templates"
            :merge-tag-sidebar-open="mergeTagSidebar.isOpen.value"
            :template-dialog-open="dialog === 'templates'"
            @opening="mergeTagSidebar.handleMenubarOpening"
            @merge-tag-toggle="mergeTagSidebar.toggle"
            @templates-open="openDialog('templates')"
            @select="handleMenu"
            ><template
                v-if="$slots['menubar-end']"
                #end
                ><slot name="menubar-end" /></template
        ></EditorMenuBar>
        <EditorToolbar
            v-if="toolbar"
            :toolbar="toolbar"
            :config="config"
            :disabled="props.disabled"
            :locked="locked"
            :active-commands="activeCommands"
            :available-commands="availableCommands"
            :inside-table="selection.state.value.insideTable"
            :formats="selection.state.value.formats"
            @command="restoreAndRun"
            @dialog="openDialog"
            ><template
                v-if="$slots['toolbar-start']"
                #start
                ><slot name="toolbar-start" /></template
            ><template
                v-if="$slots['toolbar-end']"
                #end
                ><slot name="toolbar-end" /></template
        ></EditorToolbar>
        <slot
            name="controls"
            v-bind="controls"
        />
        <div
            ref="contentWrap"
            class="erag-editor__content-wrap"
        >
            <EditorContent
                :id="props.id"
                :html="editor.html.value"
                :disabled="props.disabled"
                :readonly="locked"
                :placeholder="config.placeholder"
                :empty="editor.empty.value"
                :spellcheck="config.spellcheck"
                :direction="config.direction"
                :content-class="config.contentClass"
                :content-style="config.contentStyle"
                :label="props.ariaLabel"
                @ready="ready"
                @click="handleEditorClick"
                @focus="emit('focus', $event)"
                @blur="handleBlur"
                @input="handleInput"
                @beforeinput="handleBeforeInput"
                @keydown="handleKeydown"
                @paste="handlePaste"
                @selectionchange="selectionChanged"
            />
            <p
                v-if="uploadError"
                class="erag-editor__upload-error"
                role="alert"
            >
                <span>{{ uploadError }}</span>
                <button
                    type="button"
                    aria-label="Dismiss upload error"
                    @click="dismissUploadError"
                >
                    ×
                </button>
            </p>
            <ImageResizeOverlay
                v-if="imageResize.box.value"
                :box="imageResize.box.value"
                :deleting="imageResize.deleting.value"
                :delete-error="imageResize.deleteError.value"
                :delete-from-server="Boolean(config.imagesDeleteHandler)"
                @resize-start="imageResize.resizeStart"
                @delete="imageResize.deleteSelected(config.imagesDeleteHandler)"
            />
            <TableInteractionOverlay
                v-if="tableInteractions.tableBox.value"
                :table-box="tableInteractions.tableBox.value"
                :cell-boxes="tableInteractions.cellBoxes.value"
                @resize-start="tableInteractions.resizeStart"
            />
            <div
                v-if="editor.empty.value && !inlineImageUpload.isOpen.value && $slots.empty"
                class="erag-editor__empty"
            >
                <slot name="empty" />
            </div>
            <Transition name="erag-merge-tag-sidebar">
                <MergeTagSidebar
                    v-if="mergeTagSidebar.isOpen.value"
                    :id="mergeTagSidebar.id"
                    :items="config.mergeTags.items"
                    :disabled="locked"
                    @close="mergeTagSidebar.close"
                    @select="mergeTagSidebar.select"
                />
            </Transition>
        </div>
        <TableContextMenu
            v-if="tableInteractions.contextMenu.value"
            :position="tableInteractions.contextMenu.value"
            :multiple-cells="tableInteractions.hasMultipleCells.value"
            @select="handleTableContextAction"
        />
        <InlineImageUploadPortal
            :target="inlineImageUpload.target.value"
            :config="config"
            :state="inlineImageUpload.state"
            :error="inlineImageUpload.message.value"
            @file="inlineImageUpload.uploadFile"
            @insert-url="inlineImageUpload.insertUrl"
            @close="inlineImageUpload.close"
        />
        <EditorStatusBar
            v-if="statusbar"
            :path="selection.state.value.path"
            :counts="editor.counts.value"
            :resize="config.resize"
            :help-text="config.helpShortcutText"
            :disabled="props.disabled"
            @resize-start="editorResize.start"
            ><template
                v-if="$slots['statusbar-start']"
                #start
                ><slot name="statusbar-start" /></template
            ><template
                v-if="$slots['statusbar-end']"
                #end
                ><slot name="statusbar-end" /></template
        ></EditorStatusBar>
        <MentionDropdown
            v-if="mentions.isOpen.value"
            :items="mentions.items.value"
            :active-index="mentions.activeIndex.value"
            :state="mentions.state.value"
            :query="mentions.query.value"
            :position-style="mentions.positionStyle.value"
            @activate="mentions.setActiveIndex"
            @select="mentions.select"
            @retry="mentions.retry"
            @ready="mentions.setDropdownElement"
        >
            <template
                v-if="$slots['mention-item']"
                #item="slotProps"
            >
                <slot
                    name="mention-item"
                    v-bind="slotProps"
                />
            </template>
            <template
                v-if="$slots['mention-loading']"
                #loading="slotProps"
            >
                <slot
                    name="mention-loading"
                    v-bind="slotProps"
                />
            </template>
            <template
                v-if="$slots['mention-empty']"
                #empty="slotProps"
            >
                <slot
                    name="mention-empty"
                    v-bind="slotProps"
                />
            </template>
            <template
                v-if="$slots['mention-error']"
                #error="slotProps"
            >
                <slot
                    name="mention-error"
                    v-bind="slotProps"
                />
            </template>
        </MentionDropdown>
        <MergeTagDropdown
            v-if="mergeTags.isOpen.value"
            :items="mergeTags.items.value"
            :active-index="mergeTags.activeIndex.value"
            :query="mergeTags.query.value"
            :position-style="mergeTags.positionStyle.value"
            @activate="mergeTags.setActiveIndex"
            @select="mergeTags.select"
            @ready="mergeTags.setDropdownElement"
        />
        <MentionHoverCard
            v-if="mentions.hoverItem.value"
            :item="mentions.hoverItem.value"
            :position-style="mentions.hoverPositionStyle.value"
            @ready="mentions.setHoverCardElement"
        />
    </div>
    <EditorDialogs
        :dialog="dialog"
        :dialog-mode="dialogMode"
        :config="config"
        :link-initial="linkInitial"
        :html="editor.html.value"
        :preview-html="editor.clean(editor.html.value)"
        :source-code-editable="sourceCodeEditable"
        :root="editor.root.value"
        :word-count-data="wordCountData"
        :cell-properties-initial="cellPropertiesInitial"
        :table-properties-initial="tablePropertiesInitial"
        @close="closeDialog"
        @save-link="saveLink"
        @unlink="unlink"
        @save-media="saveMedia"
        @save-table="saveTable"
        @select-character="insertCharacter"
        @save-source="saveSource"
        @changed="syncInput"
        @save-table-properties="saveTableProperties"
        @save-cell-properties="saveCellProperties"
        @select-color="applyDialogColor"
        @insert-template="insertTemplate"
    />
</template>
