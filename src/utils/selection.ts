import { markAtomSpace } from '../core/selection';
export function saveSelection(root: HTMLElement): Range | null {
    const selection = window.getSelection();
    if (!selection?.rangeCount) return null;
    const range = selection.getRangeAt(0);
    return root.contains(range.commonAncestorContainer) ? range.cloneRange() : null;
}
export function isSelectionInside(root: HTMLElement | null): boolean {
    const selection = window.getSelection();
    return Boolean(
        selection?.rangeCount && root?.contains(selection.getRangeAt(0).commonAncestorContainer),
    );
}
export function restoreSelection(range: Range | null, root: HTMLElement): boolean {
    if (!range || !root.isConnected || !root.contains(range.commonAncestorContainer)) return false;
    const selection = root.ownerDocument.defaultView?.getSelection();
    if (!selection) return false;
    try {
        root.focus({ preventScroll: true });
        selection.removeAllRanges();
        selection.addRange(range);
        return true;
    } catch {
        return false;
    }
}
export function selectionElement(root: HTMLElement): HTMLElement | null {
    const node = window.getSelection()?.anchorNode;
    const element = node instanceof HTMLElement ? node : node?.parentElement;
    return element && root.contains(element) ? element : null;
}
export function elementPath(root: HTMLElement): string {
    const parts: string[] = [];
    let current = selectionElement(root);
    while (current && current !== root) {
        parts.unshift(current.tagName.toLowerCase());
        current = current.parentElement;
    }
    return parts.join(' > ') || 'p';
}

export function getCaretRect(range: Range): DOMRect {
    const caret = range.cloneRange();
    caret.collapse(false);
    const rect = caret.getBoundingClientRect();
    if (rect.width || rect.height) return rect;
    const clientRect = caret.getClientRects().item(0);
    if (clientRect) return clientRect;
    const element =
        caret.endContainer instanceof HTMLElement
            ? caret.endContainer
            : caret.endContainer.parentElement;
    return element?.getBoundingClientRect() ?? new DOMRect();
}

/**
 * Put the caret after an inserted inline atom (mention, merge tag). A non-breaking space
 * is added unless whitespace already follows: a plain space collapses at the end of a
 * line, so the next typed word would stick to the atom.
 */
export function placeCaretAfterAtom(range: Range, atom: ChildNode): void {
    const next = atom.nextSibling;
    if (next instanceof Text && /^[\s\u00a0]/u.test(next.data)) {
        range.setStart(next, 1);
    } else {
        const space = document.createTextNode('\u00a0');
        atom.after(space);
        markAtomSpace(space);
        range.setStartAfter(space);
    }
    range.collapse(true);
}

export function selectNodeContents(node: Node | null): boolean {
    const selection = window.getSelection();
    if (!node || !selection) return false;
    selection.selectAllChildren(node);
    return true;
}

export interface SelectionPath {
    anchor: number[];
    anchorOffset: number;
    focus: number[];
    focusOffset: number;
}

/** The selection inside root as child-index paths, so it survives replacing root's HTML. */
export function selectionPath(root: HTMLElement): SelectionPath | null {
    const selection = window.getSelection();
    const { anchorNode, focusNode } = selection ?? {};
    if (!selection || !anchorNode || !focusNode) return null;
    if (!root.contains(anchorNode) || !root.contains(focusNode)) return null;
    return {
        anchor: nodePath(root, anchorNode),
        anchorOffset: selection.anchorOffset,
        focus: nodePath(root, focusNode),
        focusOffset: selection.focusOffset,
    };
}

/** Puts back a selectionPath; falls back to the end of the content when the path no longer fits. */
export function restoreSelectionPath(root: HTMLElement, path: SelectionPath | null): void {
    const selection = window.getSelection();
    if (!selection) return;
    const anchor = path && nodeAtPath(root, path.anchor, path.anchorOffset);
    const focus = path && nodeAtPath(root, path.focus, path.focusOffset);
    try {
        if (anchor && focus) {
            selection.setBaseAndExtent(anchor.node, anchor.offset, focus.node, focus.offset);
            return;
        }
    } catch {
        // The path points past the new content: fall through to the end.
    }
    const range = document.createRange();
    range.selectNodeContents(root);
    range.collapse(false);
    selection.removeAllRanges();
    selection.addRange(range);
}

function nodePath(root: HTMLElement, node: Node): number[] {
    const path: number[] = [];
    for (let current = node; current !== root && current.parentNode; current = current.parentNode)
        path.unshift([...current.parentNode.childNodes].indexOf(current as ChildNode));
    return path;
}

function nodeAtPath(
    root: HTMLElement,
    path: number[],
    offset: number,
): { node: Node; offset: number } | null {
    let node: Node = root;
    for (const index of path) {
        const child = node.childNodes[index];
        if (!child) return null;
        node = child;
    }
    const length = node instanceof CharacterData ? node.length : node.childNodes.length;
    return offset <= length ? { node, offset } : null;
}
