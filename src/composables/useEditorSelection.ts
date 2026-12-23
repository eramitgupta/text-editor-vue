import { onBeforeUnmount, shallowRef, type Ref } from 'vue';
import { elementPath, restoreSelection, saveSelection, selectionElement } from '../utils/selection';
import { isEditorCommandActive } from '../commands/commandRegistry';
import type { EditorSelectionFormats, EditorSelectionState } from '../types';

/** Block tags the Blocks dropdown can show. */
const BLOCK_FORMAT_SELECTOR = 'p,h1,h2,h3,h4,h5,h6,pre,blockquote';
const NO_FORMATS: EditorSelectionFormats = { blocks: '', fontfamily: '', fontsize: '' };

export function useEditorSelection(root: Ref<HTMLElement | null>) {
    const savedRange = shallowRef<Range | null>(null);
    const state = shallowRef<EditorSelectionState>({
        path: 'p',
        commands: {},
        insideTable: false,
        formats: NO_FORMATS,
    });
    let frame = 0;
    function save(): void {
        if (!root.value) return;
        const range = saveSelection(root.value);
        if (range) savedRange.value = range;
    }
    function restore(): boolean {
        return root.value ? restoreSelection(savedRange.value, root.value) : false;
    }
    function update(): void {
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(() => {
            if (!root.value) return;
            const element = selectionElement(root.value);
            state.value = {
                path: elementPath(root.value),
                insideTable: Boolean(element?.closest('table')),
                formats: element ? selectionFormats(element, root.value) : NO_FORMATS,
                commands: Object.fromEntries(
                    [
                        'bold',
                        'italic',
                        'underline',
                        'strikethrough',
                        'superscript',
                        'subscript',
                        'inlineCode',
                        'alignleft',
                        'aligncenter',
                        'alignright',
                        'alignjustify',
                        'bullist',
                        'numlist',
                        'checklist',
                    ].map((id) => [id, isEditorCommandActive(root.value as HTMLElement, id)]),
                ),
            };
            save();
        });
    }
    onBeforeUnmount(() => cancelAnimationFrame(frame));
    return { savedRange, state, save, restore, update };
}

/** The block tag, font family and font size around the caret. */
function selectionFormats(element: HTMLElement, root: HTMLElement): EditorSelectionFormats {
    const block = element.closest(BLOCK_FORMAT_SELECTOR);
    return {
        blocks: block && root.contains(block) ? block.localName : '',
        fontfamily: inlineStyle(element, root, 'font-family', 'face'),
        fontsize: inlineStyle(element, root, 'font-size'),
    };
}

/** The nearest inline style (or legacy `<font>` attribute) set between the caret and the root. */
function inlineStyle(
    element: HTMLElement,
    root: HTMLElement,
    property: string,
    fontAttribute?: string,
): string {
    for (let current: HTMLElement | null = element; current && current !== root;) {
        const value = current.style.getPropertyValue(property);
        if (value) return value;
        if (fontAttribute && current.localName === 'font' && current.getAttribute(fontAttribute))
            return current.getAttribute(fontAttribute) ?? '';
        current = current.parentElement;
    }
    return '';
}
