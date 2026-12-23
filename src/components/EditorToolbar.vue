<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, shallowRef, useTemplateRef } from 'vue';
import { TOOLBAR_ITEMS, parseToolbar } from '../config/toolbarConfig';
import { isReadOnlyAction } from '../constants/editorCommands';
import { useFloatingPosition } from '../composables/useFloatingPosition';
import { useStoredFlag } from '../composables/useStoredFlag';
import { useToolbarOverflow } from '../composables/useToolbarOverflow';
import type {
    EditorToolbarGroup,
    EditorToolbarItemName,
    ListCommand,
    EditorSelectionFormats,
    ResolvedEditorInit,
    TextCaseMode,
    TextAlignmentCommand,
    ToolbarItemDefinition,
} from '../types';
import AlignmentMenu from './toolbar/AlignmentMenu.vue';
import ColorPalette from './toolbar/ColorPalette.vue';
import CaseChangeMenu from './toolbar/CaseChangeMenu.vue';
import LineHeightMenu from './toolbar/LineHeightMenu.vue';
import ListMenu from './toolbar/ListMenu.vue';
import ToolbarButton from './toolbar/ToolbarButton.vue';

const props = defineProps<{
    toolbar: boolean | string | EditorToolbarGroup[];
    config: ResolvedEditorInit;
    activeCommands: Record<string, boolean>;
    availableCommands: Record<string, boolean>;
    disabled: boolean;
    locked: boolean;
    insideTable: boolean;
    formats?: EditorSelectionFormats;
}>();
const emit = defineEmits<{ command: [id: string, value?: string]; dialog: [name: string] }>();
defineSlots<{ start(): unknown; end(): unknown }>();
const container = useTemplateRef<HTMLElement>('container');
const open = shallowRef<string | null>(null);
/** The More row stays as the user left it, even after a page reload. */
const { enabled: moreExpanded, toggle: toggleMore } = useStoredFlag(
    'erag-editor:toolbar-more-open',
);
const selectedCase = shallowRef<TextCaseMode | null>(null);
const selectedLineHeight = shallowRef<string | null>(null);
const selectedListStyles = shallowRef<Record<ListCommand, string>>({
    bullist: '',
    numlist: '',
});
const selectedAlignment = computed<TextAlignmentCommand>(() => {
    const commands: TextAlignmentCommand[] = [
        'alignleft',
        'aligncenter',
        'alignright',
        'alignjustify',
    ];

    return commands.find((command) => props.activeCommands[command]) ?? 'alignleft';
});
const selectedList = computed<ListCommand | null>(() => {
    if (props.activeCommands.numlist) return 'numlist';
    if (props.activeCommands.bullist) return 'bullist';

    return null;
});
const openListCommand = computed<ListCommand | null>(() =>
    open.value === 'bullist' || open.value === 'numlist' ? open.value : null,
);
const popover = useTemplateRef<HTMLElement>('popover');
const popoverAnchor = shallowRef<HTMLElement | null>(null);
const { style: popoverStyle } = useFloatingPosition(popoverAnchor, popover);
const groups = computed(() =>
    parseToolbar(props.toolbar)
        .map((group) => ({
            ...group,
            items: group.items.filter((name) => name !== 'more' && available(TOOLBAR_ITEMS[name])),
        }))
        .filter((group) => group.items.length > 0),
);
const count = computed(() => groups.value.length);
const layoutKey = computed(() =>
    groups.value.map((group) => `${group.name}:${group.items.join(',')}`).join('|'),
);
const { visibleCount } = useToolbarOverflow(container, count, layoutKey);
const visible = computed(() => groups.value.slice(0, visibleCount.value));
const overflow = computed(() => groups.value.slice(visibleCount.value));
function available(item: ToolbarItemDefinition): boolean {
    return !item.plugin || props.config.plugins.includes(item.plugin as never);
}
function togglePopover(name: string, event: MouseEvent): void {
    const willOpen = open.value !== name;
    open.value = willOpen ? name : null;
    popoverAnchor.value = willOpen ? (event.currentTarget as HTMLElement) : null;
}
function activate(item: ToolbarItemDefinition, event: MouseEvent): void {
    if (isDisabled(item)) return;
    if (item.name === 'casechange') {
        togglePopover('casechange', event);
    } else if (item.name === 'lineheight') {
        togglePopover('lineheight', event);
    } else if (item.name === 'alignment') {
        togglePopover('alignment', event);
    } else if (item.name === 'bullist' || item.name === 'numlist') {
        togglePopover(item.name, event);
    } else if (item.command) emit('command', item.command);
    else if (item.dialog) {
        if (item.dialog === 'forecolor' || item.dialog === 'backcolor')
            togglePopover(item.dialog, event);
        else emit('dialog', item.dialog);
    } else if (item.name === 'more') toggleMore();
}
function chooseCase(mode: TextCaseMode): void {
    selectedCase.value = mode;
    emit('command', 'changeCase', mode);
    open.value = null;
}
function chooseLineHeight(value: string): void {
    selectedLineHeight.value = value;
    emit('command', 'lineheight', value);
    open.value = null;
}
function chooseAlignment(command: TextAlignmentCommand): void {
    emit('command', command);
    open.value = null;
}
function chooseList(command: ListCommand, style: string): void {
    selectedListStyles.value = {
        ...selectedListStyles.value,
        [command]: style,
    };
    emit('command', command, style);
    open.value = null;
}
function removeList(command: ListCommand): void {
    emit('command', command);
    open.value = null;
}
/** Escape closes a toolbar menu and puts focus back on the button that opened it. */
function closePopover(): void {
    const button = popoverAnchor.value;
    open.value = null;
    button?.focus();
}
/** A click outside closes an open popover. The More row stays open until its own button is clicked. */
function outside(event: PointerEvent): void {
    const target = event.target as Node | null;
    if (target && container.value?.contains(target)) return;
    open.value = null;
}
function isHistoryCommand(item: ToolbarItemDefinition): boolean {
    return item.command === 'undo' || item.command === 'redo';
}
function isAvailable(item: ToolbarItemDefinition): boolean {
    return Boolean(item.command && props.availableCommands[item.command]);
}
function isDisabled(item: ToolbarItemDefinition): boolean {
    return (
        props.disabled ||
        (props.locked && item.name !== 'more' && !isReadOnlyAction(item)) ||
        (isHistoryCommand(item) && !isAvailable(item))
    );
}
function isActive(item: ToolbarItemDefinition): boolean {
    if (item.name === 'casechange') return open.value === 'casechange';
    if (item.name === 'lineheight') return open.value === 'lineheight';
    if (item.name === 'alignment') return open.value === 'alignment';
    if (item.name === 'bullist' || item.name === 'numlist')
        return open.value === item.name || Boolean(props.activeCommands[item.name]);
    return Boolean(item.command && !isDisabled(item) && props.activeCommands[item.command]);
}
function selectValue(item: ToolbarItemDefinition, event: Event): void {
    emit(
        'command',
        item.select === 'blocks' ? 'formatBlock' : (item.select ?? ''),
        (event.target as HTMLSelectElement).value,
    );
}
/** The option that matches the caret's format, so a dropdown follows the caret. */
function selectedOption(item: ToolbarItemDefinition): string {
    const name = item.select as keyof EditorSelectionFormats | undefined;
    const current = name ? normalizeFormat(props.formats?.[name] ?? '') : '';
    if (!current) return '';
    const match = options(item).find((option) => {
        const value = normalizeFormat(option.value);
        return value === current || value.split(',')[0] === current.split(',')[0];
    });
    return match?.value ?? '';
}
function normalizeFormat(value: string): string {
    return value
        .toLowerCase()
        .replace(/["']/g, '')
        .replace(/\s*,\s*/g, ',')
        .trim();
}
/** The alignment button shows the icon of the caret's alignment. */
function itemFor(name: EditorToolbarItemName): ToolbarItemDefinition {
    const item = TOOLBAR_ITEMS[name];
    if (name !== 'alignment') return item;
    const icon = TOOLBAR_ITEMS[selectedAlignment.value].icon;
    return icon ? { ...item, icon } : item;
}
function options(item: ToolbarItemDefinition): { label: string; value: string }[] {
    if (item.select === 'blocks') return props.config.blockFormats;
    if (item.select === 'fontfamily') return props.config.fontFamilyFormats;
    return props.config.fontSizeFormats;
}
function chooseColor(type: string, color: string): void {
    emit('command', type, color);
    open.value = null;
}
onMounted(() => document.addEventListener('pointerdown', outside));
onBeforeUnmount(() => document.removeEventListener('pointerdown', outside));
</script>

<template>
    <div
        ref="container"
        class="erag-toolbar"
        role="toolbar"
        aria-label="Text formatting toolbar"
    >
        <div
            v-if="$slots.start"
            class="erag-toolbar__slot"
            data-erag-toolbar-start
        >
            <slot name="start" />
        </div>
        <div
            v-for="(group, index) in visible"
            :key="group.name"
            class="erag-toolbar__group"
            :data-erag-toolbar-group-index="index"
        >
            <template
                v-for="name in group.items"
                :key="name"
            >
                <select
                    v-if="TOOLBAR_ITEMS[name].select && available(TOOLBAR_ITEMS[name])"
                    class="erag-toolbar__select"
                    :aria-label="TOOLBAR_ITEMS[name].label"
                    :disabled="isDisabled(TOOLBAR_ITEMS[name])"
                    :value="selectedOption(TOOLBAR_ITEMS[name])"
                    @mousedown="$emit('command', 'saveSelection')"
                    @change="selectValue(TOOLBAR_ITEMS[name], $event)"
                >
                    <option value="">{{ TOOLBAR_ITEMS[name].label }}</option>
                    <option
                        v-for="option in options(TOOLBAR_ITEMS[name])"
                        :key="option.value"
                        :value="option.value"
                    >
                        {{ option.label }}
                    </option>
                </select>
                <ToolbarButton
                    v-else-if="available(TOOLBAR_ITEMS[name])"
                    :item="itemFor(name)"
                    :active="isActive(TOOLBAR_ITEMS[name])"
                    :available="isAvailable(TOOLBAR_ITEMS[name])"
                    :disabled="isDisabled(TOOLBAR_ITEMS[name])"
                    @activate="activate"
                />
            </template>
        </div>
        <div
            v-if="overflow.length"
            class="erag-toolbar__overflow"
        >
            <ToolbarButton
                :item="TOOLBAR_ITEMS.more"
                :active="moreExpanded"
                :available="false"
                :disabled="disabled"
                @activate="activate"
            />
        </div>
        <div
            v-if="overflow.length && moreExpanded"
            class="erag-toolbar__overflow-row"
            role="toolbar"
            aria-label="More formatting options"
        >
            <div
                v-for="group in overflow"
                :key="group.name"
                class="erag-toolbar__overflow-group"
            >
                <template
                    v-for="name in group.items"
                    :key="name"
                >
                    <select
                        v-if="TOOLBAR_ITEMS[name].select"
                        class="erag-toolbar__select erag-toolbar__select--overflow"
                        :aria-label="TOOLBAR_ITEMS[name].label"
                        :disabled="isDisabled(TOOLBAR_ITEMS[name])"
                        :value="selectedOption(TOOLBAR_ITEMS[name])"
                        @mousedown="$emit('command', 'saveSelection')"
                        @change="selectValue(TOOLBAR_ITEMS[name], $event)"
                    >
                        <option value="">{{ TOOLBAR_ITEMS[name].label }}</option>
                        <option
                            v-for="option in options(TOOLBAR_ITEMS[name])"
                            :key="option.value"
                            :value="option.value"
                        >
                            {{ option.label }}
                        </option>
                    </select>
                    <ToolbarButton
                        v-else
                        :item="itemFor(name)"
                        :active="isActive(TOOLBAR_ITEMS[name])"
                        :available="isAvailable(TOOLBAR_ITEMS[name])"
                        :disabled="isDisabled(TOOLBAR_ITEMS[name])"
                        @activate="activate"
                    />
                </template>
            </div>
        </div>
        <div
            v-if="open"
            ref="popover"
            class="erag-toolbar__popover"
            :style="popoverStyle"
        >
            <ColorPalette
                v-if="open === 'forecolor'"
                :colors="config.textColors"
                current=""
                label="Text color"
                @select="chooseColor('forecolor', $event)"
            />
            <CaseChangeMenu
                v-if="open === 'casechange'"
                :mode="selectedCase"
                @select="chooseCase"
                @close="closePopover"
            />
            <LineHeightMenu
                v-if="open === 'lineheight'"
                :options="config.lineHeightFormats"
                :selected="selectedLineHeight"
                @select="chooseLineHeight"
                @close="closePopover"
            />
            <AlignmentMenu
                v-if="open === 'alignment'"
                :selected="selectedAlignment"
                @select="chooseAlignment"
                @close="closePopover"
            />
            <ListMenu
                v-if="openListCommand"
                :command="openListCommand"
                :active="selectedList === openListCommand"
                :selected-style="selectedListStyles[openListCommand]"
                @select="chooseList"
                @remove="removeList"
                @close="closePopover"
            />
            <ColorPalette
                v-if="open === 'backcolor'"
                :colors="config.backgroundColors"
                current=""
                label="Background color"
                @select="chooseColor('backcolor', $event)"
            />
        </div>
        <div
            v-if="$slots.end"
            class="erag-toolbar__slot erag-toolbar__slot--end"
            data-erag-toolbar-end
        >
            <slot name="end" />
        </div>
    </div>
</template>
