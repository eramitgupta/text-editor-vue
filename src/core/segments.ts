import { STRUCTURE_SELECTOR, blockOf, ensureBlock, isBlock } from './dom';

/** Atoms (mentions, merge tags) are handled as one piece; their inner text is not split. */
const ATOM_SELECTOR = '[contenteditable="false"]';

/**
 * Splits the text nodes at the range's edges so the range starts and ends on
 * whole text nodes. The range is updated in place.
 */
export function splitRangeEdges(range: Range): void {
    const { endContainer, endOffset } = range;
    if (endContainer instanceof Text && endOffset > 0 && endOffset < endContainer.length) {
        endContainer.splitText(endOffset);
        range.setEnd(endContainer, endOffset);
    }
    const { startContainer, startOffset } = range;
    if (startContainer instanceof Text && startOffset > 0 && startOffset < startContainer.length) {
        const tail = startContainer.splitText(startOffset);
        const sameNode = range.endContainer === startContainer;
        const end = sameNode ? range.endOffset - startOffset : range.endOffset;
        range.setStart(tail, 0);
        if (sameNode) range.setEnd(tail, end);
    }
}

/**
 * The selected pieces of content in order: text nodes, and atoms as whole
 * elements. Call `splitRangeEdges` first when the pieces will be wrapped.
 */
export function selectedSegments(root: HTMLElement, range: Range): ChildNode[] {
    const container = range.commonAncestorContainer;
    if (container instanceof Text) return isSelectedText(container, range) ? [container] : [];
    const segments: ChildNode[] = [];
    const walker = root.ownerDocument.createTreeWalker(
        container,
        NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT,
        {
            acceptNode(node) {
                if (node instanceof Element && node.matches(ATOM_SELECTOR)) {
                    return range.intersectsNode(node)
                        ? NodeFilter.FILTER_ACCEPT
                        : NodeFilter.FILTER_REJECT;
                }
                if (node instanceof Element) return NodeFilter.FILTER_SKIP;
                return NodeFilter.FILTER_ACCEPT;
            },
        },
    );
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (!root.contains(node) || isInsideAtom(node, root)) continue;
        if (node instanceof Element) segments.push(node);
        else if (node instanceof Text && isSelectedText(node, range) && !isLayoutText(node))
            segments.push(node);
    }
    return segments;
}

/** A node inside a mention or merge tag; the atom is one piece, so its text is never a segment. */
function isInsideAtom(node: Node, root: HTMLElement): boolean {
    const atom = node.parentElement?.closest(ATOM_SELECTOR);
    return Boolean(atom && root.contains(atom));
}

function isSelectedText(text: Text, range: Range): boolean {
    if (!range.intersectsNode(text) || text.length === 0) return false;
    if (text === range.endContainer && range.endOffset === 0) return false;
    if (text === range.startContainer && range.startOffset >= text.length) return false;
    return true;
}

/** Whitespace that only formats the HTML source, between blocks or inside lists and tables. */
function isLayoutText(text: Text): boolean {
    if (text.data.trim()) return false;
    const parent = text.parentElement;
    if (!parent || parent.matches(STRUCTURE_SELECTOR)) return true;
    return isBlock(text.previousSibling) || isBlock(text.nextSibling);
}

/**
 * The text blocks the range touches, in document order. With `create`, text left
 * loose in the root is wrapped in a paragraph so it can be changed as a block.
 */
export function selectedBlocks(root: HTMLElement, range: Range, create = true): HTMLElement[] {
    const blocks: HTMLElement[] = [];
    const find = (node: Node): HTMLElement | null =>
        blockOf(node, root) ?? (create ? ensureBlock(node, root) : null);
    const add = (block: HTMLElement | null): void => {
        if (block && !blocks.includes(block)) blocks.push(block);
    };
    if (range.collapsed) {
        add(find(nodeAt(range.startContainer, range.startOffset)));
        return blocks;
    }
    const walker = root.ownerDocument.createTreeWalker(
        range.commonAncestorContainer,
        NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT,
    );
    const start = range.commonAncestorContainer;
    if (start instanceof Text) {
        add(find(start));
        return blocks;
    }
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (!range.intersectsNode(node)) continue;
        const leaf =
            (node instanceof Text && isSelectedText(node, range) && !isLayoutText(node)) ||
            (node instanceof Element && node.matches('br,img,video,iframe,input'));
        if (!leaf) continue;
        add(find(node));
    }
    if (!blocks.length) add(find(nodeAt(range.startContainer, range.startOffset)));
    return blocks;
}

/** The node a boundary point points into: the child at `offset`, or the container itself. */
export function nodeAt(container: Node, offset: number): Node {
    if (container instanceof Text) return container;
    const child = container.childNodes[offset] ?? container.childNodes[offset - 1];
    if (!child) return container;
    return isBlock(child) && child.firstChild ? child.firstChild : child;
}
