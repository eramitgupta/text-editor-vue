import { escapeHtml, insertAtSelection } from '../utils/html';
import type { ClipboardContent, NativeEditorCommand } from '../types';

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

async function writeSelection(
    root: HTMLElement,
    cut: boolean,
    executeCommand: NativeEditorCommand,
): Promise<boolean> {
    const content = selectedContent(root);
    if (!content) return false;
    editorClipboard = content;
    if (executeCommand(cut ? 'cut' : 'copy')) return true;
    if (!navigator.clipboard?.writeText) return false;
    await navigator.clipboard.writeText(content.text);
    if (cut) executeCommand('delete');
    return true;
}

async function readSystemClipboard(): Promise<string | null> {
    if (!navigator.clipboard?.readText) return null;
    try {
        return await navigator.clipboard.readText();
    } catch {
        return null;
    }
}

async function pasteSelection(
    root: HTMLElement,
    plainText: boolean,
    executeCommand: NativeEditorCommand,
): Promise<boolean> {
    if (executeCommand('paste')) return true;
    const systemText = await readSystemClipboard();
    const fromEditor =
        editorClipboard && (systemText === null || systemText === editorClipboard.text);
    if (fromEditor && editorClipboard && !plainText)
        return insertUndoable(root, editorClipboard.html, executeCommand);
    const text = fromEditor && editorClipboard ? editorClipboard.text : systemText;
    if (text === null) return false;
    root.focus({ preventScroll: true });
    return executeCommand('insertText', text) || insertAtSelection(root, escapeHtml(text));
}

const PASTE_MARK = 'data-erag-paste';

/**
 * Inserts through the browser so Undo can take the paste back. Chromium and
 * WebKit copy computed styles onto what they insert, so each pasted element
 * gets its own style back. That runs on the input event, before the editor
 * reads its HTML. Falls back to a direct insert.
 */
function insertUndoable(
    root: HTMLElement,
    html: string,
    executeCommand: NativeEditorCommand,
): boolean {
    const template = document.createElement('template');
    template.innerHTML = html;
    const elements = [...template.content.querySelectorAll('*')];
    const styles = elements.map((element) => element.getAttribute('style'));
    elements.forEach((element, index) => element.setAttribute(PASTE_MARK, String(index)));
    const restoreStyles = (): void => {
        for (const element of root.querySelectorAll(`[${PASTE_MARK}]`)) {
            const style = styles[Number(element.getAttribute(PASTE_MARK))];
            if (style == null) element.removeAttribute('style');
            else element.setAttribute('style', style);
            element.removeAttribute(PASTE_MARK);
        }
    };
    root.focus({ preventScroll: true });
    root.addEventListener('input', restoreStyles, { capture: true });
    try {
        if (!executeCommand('insertHTML', template.innerHTML)) return insertAtSelection(root, html);
    } finally {
        root.removeEventListener('input', restoreStyles, { capture: true });
    }
    restoreStyles();
    return true;
}

export async function executeClipboardCommand(
    root: HTMLElement,
    id: 'cut' | 'copy' | 'paste' | 'pasteText',
    executeCommand: NativeEditorCommand,
): Promise<boolean> {
    try {
        if (id === 'copy' || id === 'cut') {
            return writeSelection(root, id === 'cut', executeCommand);
        }

        return pasteSelection(root, id === 'pasteText', executeCommand);
    } catch {
        return false;
    }
}
