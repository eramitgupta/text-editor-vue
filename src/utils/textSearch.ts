const BLOCK_SELECTOR =
    'address,article,aside,blockquote,caption,dd,details,div,dl,dt,fieldset,figcaption,figure,footer,form,h1,h2,h3,h4,h5,h6,header,li,nav,ol,p,pre,section,table,td,th,tr,ul';
/** Placed between blocks so a match never runs from one paragraph into the next. */
const BLOCK_SEPARATOR = '\u0000';

interface TextEntry {
    node: Text;
    start: number;
}

export interface TextIndex {
    text: string;
    entries: TextEntry[];
}

/**
 * The editor's text as one string, with the text node each offset belongs to.
 * Text in different blocks is kept apart by a separator that no search can match.
 */
export function buildTextIndex(root: HTMLElement): TextIndex {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const entries: TextEntry[] = [];
    let text = '';
    let previousBlock: Element | null | undefined;
    for (
        let node = walker.nextNode() as Text | null;
        node;
        node = walker.nextNode() as Text | null
    ) {
        const block = node.parentElement?.closest(BLOCK_SELECTOR);
        const insideRoot = block && root.contains(block) && block !== root ? block : null;
        if (previousBlock !== undefined && insideRoot !== previousBlock) text += BLOCK_SEPARATOR;
        previousBlock = insideRoot;
        entries.push({ node, start: text.length });
        text += node.data;
    }
    return { text, entries };
}

/** The text index offset of a DOM point, or -1 when the point is not in an indexed text node. */
export function textIndexOffset(index: TextIndex, node: Node, offset: number): number {
    const entry = index.entries.find((item) => item.node === node);
    return entry ? entry.start + offset : -1;
}

/** The DOM range that covers text offsets start..end of a text index. */
export function rangeFromTextIndex(index: TextIndex, start: number, end: number): Range | null {
    let first: TextEntry | undefined;
    let last: TextEntry | undefined;
    for (const entry of index.entries) {
        if (entry.start <= start) first = entry;
        if (entry.start < end) last = entry;
    }
    if (!first || !last) return null;
    const range = document.createRange();
    range.setStart(first.node, Math.min(start - first.start, first.node.length));
    range.setEnd(last.node, Math.min(end - last.start, last.node.length));
    return range;
}

export function selectRange(range: Range): void {
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
}
