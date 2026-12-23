import { blockOf, fillEmptyBlock, hasContent, splitAt } from './dom';
import { blockAtCaret, deleteRange, deleteSelection, insertText } from './insert';
import { liftListItem, listItemOf } from './lists';
import { pendingFormat } from './pending';
import {
    editorRange,
    keepSelection,
    placeCaret,
    placeCaretAfter,
    typedSpaceIsAtomSpace,
} from './selection';
import { nodeAt } from './segments';

/** Browser formatting inputs (shortcuts the editor does not catch) mapped to editor commands. */
const FORMAT_INPUT_COMMANDS: Record<string, string> = {
    formatBold: 'bold',
    formatItalic: 'italic',
    formatUnderline: 'underline',
    formatStrikeThrough: 'strikethrough',
    formatSuperscript: 'superscript',
    formatSubscript: 'subscript',
};
/** Blocks that are part of a larger structure, so Enter adds a line break inside them. */
const LINE_BREAK_BLOCK_SELECTOR = 'td,th,dd,dt,caption,figcaption';
/** Deletions the editor does itself when text is selected, so the browser adds no style spans. */
const SELECTION_DELETE_INPUT = /^delete(Content|Word|SoftLine|HardLine)(Backward|Forward)$/;
/** Blocks after which Enter starts a plain paragraph instead of another block of the same kind. */
const PARAGRAPH_AFTER_SELECTOR = 'h1,h2,h3,h4,h5,h6,pre,blockquote';

export function formatCommandForInput(event: InputEvent): string | null {
    return FORMAT_INPUT_COMMANDS[event.inputType] ?? null;
}

/**
 * Handles the inputs the editor writes itself: Enter, deleting or typing over a
 * selection, and typing that needs a pending format or a paragraph to go into.
 * Returns true when the content changed.
 */
export function handleBeforeInput(root: HTMLElement, event: InputEvent): boolean {
    if (event.inputType === 'insertParagraph') {
        event.preventDefault();
        return splitBlock(root);
    }
    if (SELECTION_DELETE_INPUT.test(event.inputType)) {
        const range = editorRange(root);
        if (!range || range.collapsed) return false;
        event.preventDefault();
        return deleteSelection(root);
    }
    if (event.inputType !== 'insertText' || !event.data) return false;
    const range = editorRange(root);
    if (!range) return false;
    if (typedSpaceIsAtomSpace(range, event.data)) {
        event.preventDefault();
        return false;
    }
    const loose = !blockOf(nodeAt(range.startContainer, range.startOffset), root);
    const pending = range.collapsed && pendingFormat(root, range);
    if (!loose && !pending && range.collapsed) return false;
    event.preventDefault();
    return insertText(root, event.data);
}

/** Splits the block at the caret, the way Enter does, and puts the caret in the new block. */
export function splitBlock(root: HTMLElement): boolean {
    const range = editorRange(root);
    if (!range) return false;
    deleteRange(root, range);
    const block = blockAtCaret(root, range);
    if (!block) return insertParagraphs(root, range);
    if (block.matches(LINE_BREAK_BLOCK_SELECTOR)) return insertLineBreak(range);
    const item = listItemOf(block, root);
    if (item && !hasContent(withoutNestedLists(item)))
        return keepSelection(root, () => liftListItem(item, root));
    const target = item ?? block;
    let next = splitAt(range.startContainer, range.startOffset, target) as HTMLElement | null;
    if (!next) {
        const tag = target.matches(PARAGRAPH_AFTER_SELECTOR) ? 'p' : target.localName;
        next = root.ownerDocument.createElement(tag);
        target.after(next);
    }
    fillEmptyBlock(target);
    fillEmptyBlock(next);
    placeCaretAtStart(next);
    next.scrollIntoView?.({ block: 'nearest' });
    return true;
}

function insertParagraphs(root: HTMLElement, range: Range): boolean {
    const document = root.ownerDocument;
    const first = document.createElement('p');
    const second = document.createElement('p');
    fillEmptyBlock(first);
    fillEmptyBlock(second);
    const fragment = document.createDocumentFragment();
    fragment.append(first, second);
    range.insertNode(fragment);
    placeCaretAtStart(second);
    return true;
}

function insertLineBreak(range: Range): boolean {
    const document = range.startContainer.ownerDocument ?? window.document;
    const lineBreak = document.createElement('br');
    range.insertNode(lineBreak);
    const after = lineBreak.nextSibling;
    const atEnd = !after || (after instanceof Text && !after.data && !after.nextSibling);
    if (atEnd) lineBreak.after(document.createElement('br'));
    placeCaretAfter(lineBreak);
    return true;
}

function withoutNestedLists(item: HTMLLIElement): HTMLElement {
    const clone = item.cloneNode(true) as HTMLElement;
    clone.querySelectorAll('ul,ol').forEach((list) => list.remove());
    return clone;
}

function placeCaretAtStart(block: HTMLElement): void {
    let node: Node = block;
    while (node.firstChild && !(node.firstChild instanceof HTMLBRElement)) {
        const child: ChildNode = node.firstChild;
        if (child instanceof Element && child.getAttribute('contenteditable') === 'false') break;
        node = child;
    }
    placeCaret(node, 0);
}
