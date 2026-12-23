import { blockOf, ensureBlock, fillEmptyBlock, hasContent } from './dom';
import { insertWithPendingFormat } from './marks';
import { pendingFormat } from './pending';
import { editorRange, placeCaret } from './selection';
import { nodeAt } from './segments';

/** Containers that are removed once a delete leaves them empty. */
const EMPTY_WRAPPER_SELECTOR = 'ul,ol,li,blockquote,div';

/** Deletes the range; when it spans two blocks the second one joins the first. */
export function deleteRange(root: HTMLElement, range: Range): void {
    if (range.collapsed) return;
    const startBlock = blockOf(range.startContainer, root);
    const endBlock = blockOf(range.endContainer, root);
    const { startContainer, startOffset } = range;
    range.deleteContents();
    const joinable =
        startBlock?.isConnected &&
        endBlock?.isConnected &&
        startBlock !== endBlock &&
        !startBlock.contains(endBlock) &&
        !endBlock.contains(startBlock);
    if (joinable) {
        startBlock.append(...endBlock.childNodes);
        removeWithEmptyWrappers(endBlock, root);
    }
    if (!hasContent(root)) {
        // Deleting everything leaves one empty paragraph, not an empty list, table or heading shell.
        const paragraph = root.ownerDocument.createElement('p');
        fillEmptyBlock(paragraph);
        root.replaceChildren(paragraph);
        range.setStart(paragraph, 0);
        range.collapse(true);
        return;
    }
    if (startBlock?.isConnected) fillEmptyBlock(startBlock);
    // A delete across blocks moves the range up to the root; the caret belongs where the selection started.
    if (startContainer.isConnected && root.contains(startContainer)) {
        range.setStart(startContainer, Math.min(startOffset, nodeLength(startContainer)));
    }
    range.collapse(true);
}

function nodeLength(node: Node): number {
    return node instanceof CharacterData ? node.length : node.childNodes.length;
}

export function deleteSelection(root: HTMLElement): boolean {
    const range = editorRange(root);
    if (!range || range.collapsed) return false;
    deleteRange(root, range);
    placeCaret(range.startContainer, range.startOffset);
    return true;
}

/** Inserts plain text at the caret, replacing any selection, and keeps text in a block. */
export function insertText(root: HTMLElement, text: string): boolean {
    root.focus({ preventScroll: true });
    const range = editorRange(root) ?? rangeAtEnd(root);
    if (range.collapsed && pendingFormat(root, range)) return insertWithPendingFormat(root, text);
    deleteRange(root, range);
    const { startContainer: container, startOffset: offset } = range;
    const block = blockFor(root, range);
    if (container instanceof Text && container.isConnected) {
        container.insertData(offset, text);
        placeCaret(container, offset + text.length);
    } else {
        const node = root.ownerDocument.createTextNode(text);
        range.insertNode(node);
        placeCaret(node, text.length);
    }
    if (block) dropPlaceholderBreak(block);
    return true;
}

/** The block for the caret; a caret loose in the root gets a new paragraph to type into. */
function blockFor(root: HTMLElement, range: Range): HTMLElement | null {
    const block = blockAtCaret(root, range);
    if (block) return block;
    const paragraph = root.ownerDocument.createElement('p');
    range.insertNode(paragraph);
    range.setStart(paragraph, 0);
    range.collapse(true);
    return paragraph;
}

/**
 * The block around a collapsed range. Text loose in the root is first wrapped in a
 * paragraph, and the range moves into it at the same place in the text.
 */
export function blockAtCaret(root: HTMLElement, range: Range): HTMLElement | null {
    const { startContainer: container, startOffset: offset } = range;
    const node = nodeAt(container, offset);
    if (node === root) return null;
    const existing = blockOf(node, root);
    if (existing) return existing;
    const next = container instanceof Text ? null : (container.childNodes[offset] ?? null);
    const previous = container instanceof Text ? null : (container.childNodes[offset - 1] ?? null);
    const block = ensureBlock(node, root);
    if (!block || block.contains(range.startContainer)) return block;
    if (container instanceof Text && block.contains(container)) range.setStart(container, offset);
    else if (next && block.contains(next)) range.setStartBefore(next);
    else if (previous && block.contains(previous)) range.setStartAfter(previous);
    else range.setStart(block, 0);
    range.collapse(true);
    return block;
}

/** An empty block keeps a `<br>` so the caret can sit in it; once it has text it is not needed. */
function dropPlaceholderBreak(block: HTMLElement): void {
    const last = block.lastChild;
    if (!(last instanceof HTMLBRElement) || last.previousSibling instanceof HTMLBRElement) return;
    const clone = block.cloneNode(true) as HTMLElement;
    clone.lastChild?.remove();
    if (hasContent(clone)) last.remove();
}

function removeWithEmptyWrappers(element: Element, root: HTMLElement): void {
    let parent = element.parentElement;
    element.remove();
    while (
        parent &&
        parent !== root &&
        parent.matches(EMPTY_WRAPPER_SELECTOR) &&
        !hasContent(parent)
    ) {
        const next: HTMLElement | null = parent.parentElement;
        parent.remove();
        parent = next;
    }
}

function rangeAtEnd(root: HTMLElement): Range {
    const range = root.ownerDocument.createRange();
    range.selectNodeContents(root);
    range.collapse(false);
    return range;
}
