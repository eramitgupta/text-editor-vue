import { currentNode } from './dom';

/** The selection's range when it lies inside the editor. */
export function editorRange(root: HTMLElement): Range | null {
    const selection = root.ownerDocument.getSelection();
    if (!selection?.rangeCount) return null;
    const range = selection.getRangeAt(0);
    return root.contains(range.commonAncestorContainer) ? range : null;
}

export function selectRange(range: Range): void {
    const selection = range.startContainer.ownerDocument?.getSelection();
    if (!selection) return;
    selection.removeAllRanges();
    selection.addRange(range);
}

export function placeCaret(node: Node, offset: number): void {
    const range = (node.ownerDocument ?? document).createRange();
    range.setStart(node, offset);
    range.collapse(true);
    selectRange(range);
}

export function placeCaretAfter(node: Node): void {
    const range = (node.ownerDocument ?? document).createRange();
    range.setStartAfter(node);
    range.collapse(true);
    selectRange(range);
}

/** Selects from the start of `first` to the end of `last`. */
export function selectBetween(first: Node, last: Node): void {
    const range = (first.ownerDocument ?? document).createRange();
    if (first instanceof Text) range.setStart(first, 0);
    else range.setStartBefore(first);
    if (last instanceof Text) range.setEnd(last, last.length);
    else range.setEndAfter(last);
    selectRange(range);
}

interface SelectionPoints {
    startContainer: Node;
    startOffset: number;
    endContainer: Node;
    endOffset: number;
}

/**
 * Runs a change that moves or renames the selected nodes, then puts the selection
 * back on the same nodes. Text nodes are moved, never recreated, so their offsets hold.
 */
export function keepSelection<T>(root: HTMLElement, change: () => T): T {
    const range = editorRange(root);
    const points: SelectionPoints | null = range
        ? {
              startContainer: range.startContainer,
              startOffset: range.startOffset,
              endContainer: range.endContainer,
              endOffset: range.endOffset,
          }
        : null;
    const result = change();
    if (points) restorePoints(root, points);
    return result;
}

function restorePoints(root: HTMLElement, points: SelectionPoints): void {
    const start = currentNode(points.startContainer);
    const end = currentNode(points.endContainer);
    if (!root.contains(start) || !root.contains(end)) return;
    const range = root.ownerDocument.createRange();
    try {
        range.setStart(start, Math.min(points.startOffset, nodeLength(start)));
        range.setEnd(end, Math.min(points.endOffset, nodeLength(end)));
    } catch {
        return;
    }
    selectRange(range);
}

function nodeLength(node: Node): number {
    return node instanceof CharacterData ? node.length : node.childNodes.length;
}

/** Spaces the editor added after a mention or merge tag, until the user types next to them. */
const atomSpaces = new WeakSet<Text>();

/** Remembers the space added after an inserted mention or merge tag. */
export function markAtomSpace(space: Text): void {
    atomSpaces.add(space);
}

/**
 * True when a space typed now would double the space the editor added after a mention or
 * merge tag. Only the first input next to that space counts; after it the space is ordinary.
 */
export function typedSpaceIsAtomSpace(range: Range, data: string): boolean {
    const { startContainer: container, startOffset: offset } = range;
    // The caret sits in the space's text node, or in its parent right after it.
    const inside = container instanceof Text;
    const node = inside ? container : container.childNodes[offset - 1];
    if (!(node instanceof Text) || !atomSpaces.has(node)) return false;
    atomSpaces.delete(node);
    const afterSpace = inside ? offset === 1 : node.length === 1;
    return data === ' ' && range.collapsed && afterSpace;
}
