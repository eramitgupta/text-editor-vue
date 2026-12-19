import { deleteSelection } from '../core';
import { escapeHtml, insertAtSelection } from '../utils/html';
import type { ClipboardContent } from '../types';

let editorClipboard: ClipboardContent | null = null;

function selectedContent(root: HTMLElement): ClipboardContent | null {
    const selection = window.getSelection();
    if (!selection?.rangeCount || selection.isCollapsed) return null;
    const range = selection.getRangeAt(0);
    if (!root.contains(range.commonAncestorContainer)) return null;
    const container = document.createElement('div');
    container.append(withInlineFormatting(range, root));
    return { html: container.innerHTML, text: selection.toString() };
}

/**
 * A selection inside <strong>, <a> and the like clones as bare text, so the
 * formatting around it is put back the way a native copy keeps it.
 */
function withInlineFormatting(range: Range, root: HTMLElement): Node {
    let content: Node = range.cloneContents();
    const start = range.commonAncestorContainer;
    let element = start instanceof Element ? start : start.parentElement;
    while (element && element !== root && root.contains(element)) {
        if (element.matches(INLINE_FORMATTING_SELECTOR)) {
            const wrapper = element.cloneNode(false);
            wrapper.appendChild(content);
            content = wrapper;
        }
        element = element.parentElement;
    }
    return content;
}

const INLINE_FORMATTING_SELECTOR =
    'a,abbr,b,cite,code,del,em,font,i,ins,kbd,mark,q,s,small,span,strike,strong,sub,sup,u';

async function writeSelection(root: HTMLElement, cut: boolean): Promise<boolean> {
    const content = selectedContent(root);
    if (!content) return false;
    editorClipboard = content;
    if (cut) deleteSelection(root);
    await writeSystemClipboard(content);
    return true;
}

/** Puts the content on the system clipboard as HTML and text where the browser allows it. */
async function writeSystemClipboard(content: ClipboardContent): Promise<void> {
    try {
        if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
            await navigator.clipboard.write([
                new ClipboardItem({
                    'text/html': new Blob([content.html], { type: 'text/html' }),
                    'text/plain': new Blob([content.text], { type: 'text/plain' }),
                }),
            ]);
            return;
        }
        await navigator.clipboard?.writeText(content.text);
    } catch {
        // The editor keeps its own copy, so pasting inside the editor still works.
    }
}

async function readSystemClipboard(): Promise<string | null> {
    if (!navigator.clipboard?.readText) return null;
    try {
        return await navigator.clipboard.readText();
    } catch {
        return null;
    }
}

/**
 * Pastes the editor's own copy with its formatting when the system clipboard still
 * holds the same text; anything else is pasted as plain text.
 */
async function pasteSelection(root: HTMLElement, plainText: boolean): Promise<boolean> {
    const systemText = await readSystemClipboard();
    const fromEditor =
        editorClipboard && (systemText === null || systemText === editorClipboard.text);
    if (fromEditor && editorClipboard && !plainText)
        return insertAtSelection(root, editorClipboard.html);
    const text = fromEditor && editorClipboard ? editorClipboard.text : systemText;
    if (text === null) return false;
    return insertAtSelection(root, escapeHtml(text).replaceAll('\n', '<br>'));
}

export async function executeClipboardCommand(
    root: HTMLElement,
    id: 'cut' | 'copy' | 'paste' | 'pasteText',
): Promise<boolean> {
    try {
        if (id === 'copy' || id === 'cut') return await writeSelection(root, id === 'cut');
        return await pasteSelection(root, id === 'pasteText');
    } catch {
        return false;
    }
}
