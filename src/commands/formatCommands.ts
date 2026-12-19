import {
    applyInlineStyle,
    clearFormatting,
    indent,
    outdent,
    setAlignment,
    setBlockStyle,
    setBlockType,
    toggleMark,
} from '../core';
import { ALIGNMENT_COMMANDS, MARK_COMMANDS } from '../constants/editorCommands';
import type { TextCaseMode } from '../types';

/** Runs a formatting command on the selection. An empty colour or size removes it. */
export function executeFormatCommand(root: HTMLElement, id: string, value?: string): boolean {
    root.focus({ preventScroll: true });
    const mark = MARK_COMMANDS[id];
    if (mark) return toggleMark(root, mark);
    const alignment = ALIGNMENT_COMMANDS[id];
    if (alignment) return setAlignment(root, alignment);
    if (id === 'removeformat') return clearFormatting(root);
    if (id === 'formatBlock') return setBlockType(root, value ?? 'p');
    if (id === 'fontfamily') return applyInlineStyle(root, 'font-family', value ?? '');
    if (id === 'fontsize') return applyInlineStyle(root, 'font-size', value ?? '');
    if (id === 'lineheight') return setBlockStyle(root, 'line-height', value ?? '');
    if (id === 'forecolor') return applyInlineStyle(root, 'color', value ?? '');
    if (id === 'backcolor') return applyInlineStyle(root, 'background-color', value ?? '');
    if (id === 'indent') return indent(root);
    if (id === 'outdent') return outdent(root);
    if (id === 'selectall') {
        root.ownerDocument.getSelection()?.selectAllChildren(root);
        return false;
    }
    if (id === 'changeCase' && isTextCaseMode(value)) return changeSelectionCase(root, value);
    return false;
}

function changeSelectionCase(root: HTMLElement, mode: TextCaseMode): boolean {
    const selection = window.getSelection();
    if (!selection?.rangeCount || selection.isCollapsed) return false;
    const range = selection.getRangeAt(0);
    if (!root.contains(range.commonAncestorContainer)) return false;
    const fragment = range.extractContents();
    const first = fragment.firstChild;
    const last = fragment.lastChild;
    if (!first || !last) return false;
    const walker = document.createTreeWalker(fragment, NodeFilter.SHOW_TEXT);
    let node = walker.nextNode();
    while (node) {
        node.textContent = transformCase(node.textContent ?? '', mode);
        node = walker.nextNode();
    }
    range.insertNode(fragment);
    const selectedRange = document.createRange();
    selectedRange.setStartBefore(first);
    selectedRange.setEndAfter(last);
    selection.removeAllRanges();
    selection.addRange(selectedRange);
    return true;
}

function transformCase(value: string, mode: TextCaseMode): string {
    if (mode === 'lowercase') return value.toLocaleLowerCase();
    if (mode === 'uppercase') return value.toLocaleUpperCase();
    return value
        .toLocaleLowerCase()
        .replace(
            /(^|[^\p{L}\p{N}])(\p{L})/gu,
            (_, boundary: string, letter: string) => `${boundary}${letter.toLocaleUpperCase()}`,
        );
}

function isTextCaseMode(value: string | undefined): value is TextCaseMode {
    return value === 'lowercase' || value === 'uppercase' || value === 'titlecase';
}
