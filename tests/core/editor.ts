import { afterEach } from 'vitest';

const roots: HTMLElement[] = [];

afterEach(() => {
    roots.splice(0).forEach((root) => root.remove());
    document.getSelection()?.removeAllRanges();
});

/**
 * Mounts an editable root with `html` and selects what its markers say:
 * `[` and `]` mark a selection, `|` marks a caret. Markers are removed.
 */
export function mount(html: string): HTMLElement {
    const root = document.createElement('div');
    root.contentEditable = 'true';
    root.innerHTML = html;
    document.body.append(root);
    roots.push(root);
    const start = takeMarker(root, /[[|]/u);
    const end = start?.marker === '[' ? takeMarker(root, /\]/u) : null;
    if (start) {
        const range = document.createRange();
        range.setStart(start.node, start.offset);
        if (end) range.setEnd(end.node, end.offset);
        else range.collapse(true);
        const selection = document.getSelection();
        selection?.removeAllRanges();
        selection?.addRange(range);
    }
    return root;
}

/** Puts the caret at a point, for content that cannot hold a marker. */
export function caretAt(node: Node, offset: number): void {
    const range = document.createRange();
    range.setStart(node, offset);
    range.collapse(true);
    const selection = document.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
}

export function selectedText(): string {
    return document.getSelection()?.toString() ?? '';
}

interface Marker {
    marker: string;
    node: Node;
    offset: number;
}

function takeMarker(root: HTMLElement, pattern: RegExp): Marker | null {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const text = node as Text;
        const match = pattern.exec(text.data);
        if (!match) continue;
        text.deleteData(match.index, 1);
        if (text.data) return { marker: match[0], node: text, offset: match.index };
        const parent = text.parentNode as Node;
        const offset = [...parent.childNodes].indexOf(text);
        text.remove();
        return { marker: match[0], node: parent, offset };
    }
    return null;
}
