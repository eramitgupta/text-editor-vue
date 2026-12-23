<script setup lang="ts">
import { computed, shallowRef, useTemplateRef, watch } from 'vue';
import { deleteSelection, insertText } from '../../core';
import {
    buildTextIndex,
    rangeFromTextIndex,
    selectRange,
    textIndexOffset,
} from '../../utils/textSearch';
import BaseDialog from './BaseDialog.vue';
const { root } = defineProps<{ root: HTMLElement }>();
const emit = defineEmits<{ close: []; changed: [] }>();
const findInput = useTemplateRef<HTMLInputElement>('findInput');
const find = shallowRef('');
const replacement = shallowRef('');
const matchCase = shallowRef(false);
const wholeWord = shallowRef(false);
const index = shallowRef(-1);
/** The editor's DOM is not reactive, so its text is read again whenever a search step needs it. */
const textIndex = shallowRef(buildTextIndex(root));
function refreshTextIndex(): void {
    textIndex.value = buildTextIndex(root);
}
const matches = computed(() => {
    if (!find.value) return [];
    const flags = matchCase.value ? 'g' : 'gi';
    const source = wholeWord.value ? `\\b${escapeRegExp(find.value)}\\b` : escapeRegExp(find.value);
    return [...textIndex.value.text.matchAll(new RegExp(source, flags))].map((match) => ({
        start: match.index ?? 0,
        end: (match.index ?? 0) + match[0].length,
    }));
});
watch([find, matchCase, wholeWord], () => {
    refreshTextIndex();
    index.value = -1;
});
function select(position: number): void {
    const match = matches.value[position];
    const range = match && rangeFromTextIndex(textIndex.value, match.start, match.end);
    if (!range) return;
    index.value = position;
    selectRange(range);
}
function navigate(offset: number): void {
    refreshTextIndex();
    if (!matches.value.length) return;
    select((index.value + offset + matches.value.length) % matches.value.length);
}
function replaceRange(range: Range): void {
    selectRange(range);
    if (replacement.value) insertText(root, replacement.value);
    else deleteSelection(root);
}
/** The match the editor selection covers exactly, so a match picked by hand is the one replaced. */
function selectedMatch(): number {
    const selection = window.getSelection();
    const range = selection?.rangeCount ? selection.getRangeAt(0) : null;
    if (!range || range.collapsed || !root.contains(range.commonAncestorContainer)) return -1;
    const start = textIndexOffset(textIndex.value, range.startContainer, range.startOffset);
    const end = textIndexOffset(textIndex.value, range.endContainer, range.endOffset);
    return matches.value.findIndex((match) => match.start === start && match.end === end);
}
function replace(all: boolean): void {
    refreshTextIndex();
    const picked = selectedMatch();
    const current = matches.value[picked === -1 ? Math.max(index.value, 0) : picked];
    if (!current) return;
    const targets = all ? [...matches.value].reverse() : [current];
    const ranges = targets.map((match) =>
        rangeFromTextIndex(textIndex.value, match.start, match.end),
    );
    root.focus({ preventScroll: true });
    for (const range of ranges) if (range) replaceRange(range);
    refreshTextIndex();
    emit('changed');
    findInput.value?.focus({ preventScroll: true });
    index.value = -1;
    if (all) return;
    const resume = current.start + replacement.value.length;
    const next = matches.value.findIndex((match) => match.start >= resume);
    if (matches.value.length) select(next === -1 ? 0 : next);
}
function escapeRegExp(value: string): string {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
</script>
<template>
    <BaseDialog
        title="Find and replace"
        @close="emit('close')"
        ><div class="erag-dialog__form">
            <label class="erag-field"
                ><span class="erag-field__label">Find</span
                ><input
                    ref="findInput"
                    v-model="find"
                    class="erag-field__input" /></label
            ><label class="erag-field"
                ><span class="erag-field__label">Replace with</span
                ><input
                    v-model="replacement"
                    class="erag-field__input"
            /></label>
            <div class="erag-field__row">
                <label class="erag-field__check"
                    ><input
                        v-model="matchCase"
                        type="checkbox"
                    />
                    Match case</label
                ><label class="erag-field__check"
                    ><input
                        v-model="wholeWord"
                        type="checkbox"
                    />
                    Whole word</label
                >
            </div>
            <p class="erag-find__count">
                {{ matches.length ? `${index + 1} of ${matches.length}` : 'No matches' }}
            </p>
        </div>
        <template #footer
            ><button
                type="button"
                class="erag-button"
                @click="navigate(-1)"
            >
                Previous</button
            ><button
                type="button"
                class="erag-button"
                @click="navigate(1)"
            >
                Next</button
            ><button
                type="button"
                class="erag-button"
                @click="replace(false)"
            >
                Replace</button
            ><button
                type="button"
                class="erag-button erag-button--primary"
                @click="replace(true)"
            >
                Replace all
            </button></template
        ></BaseDialog
    >
</template>
