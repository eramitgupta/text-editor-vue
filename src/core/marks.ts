import {
    FORMATTING_SELECTOR,
    ancestorMatching,
    blockOf,
    elementOf,
    hasContent,
    mergeSiblings,
    removeAncestor,
    removeEmptyInlines,
    splitAt,
} from './dom';
import { clearPendingFormat, ensurePendingFormat, pendingFormat } from './pending';
import { editorRange, placeCaret, selectBetween } from './selection';
import { nodeAt, selectedSegments, splitRangeEdges } from './segments';

export type MarkName =
    'bold' | 'italic' | 'underline' | 'strikethrough' | 'superscript' | 'subscript' | 'code';

interface MarkSpec {
    /** The element the editor writes. */
    tag: string;
    /** Every element that counts as this mark, including older forms such as `<b>`. */
    selector: string;
    /** Marks that cannot be combined with this one. */
    excludes: MarkName[];
}

const MARKS: Record<MarkName, MarkSpec> = {
    bold: { tag: 'strong', selector: 'strong,b', excludes: [] },
    italic: { tag: 'em', selector: 'em,i', excludes: [] },
    underline: { tag: 'u', selector: 'u', excludes: [] },
    strikethrough: { tag: 's', selector: 's,strike,del', excludes: [] },
    superscript: { tag: 'sup', selector: 'sup', excludes: ['subscript'] },
    subscript: { tag: 'sub', selector: 'sub', excludes: ['superscript'] },
    code: { tag: 'code', selector: 'code:not(pre code)', excludes: [] },
};

const MARK_NAMES = Object.keys(MARKS) as MarkName[];

export function isMarkName(id: string): id is MarkName {
    return id in MARKS;
}

export function isMarkActive(root: HTMLElement, name: MarkName): boolean {
    const range = editorRange(root);
    if (!range) return false;
    if (range.collapsed) {
        const pending = pendingFormat(root, range);
        if (pending?.add.has(name)) return true;
        if (pending?.remove.has(name)) return false;
        return Boolean(markAtCaret(range, name, root));
    }
    const segments = selectedSegments(root, range);
    return segments.length > 0 && segments.every((segment) => markOf(segment, name, root));
}

/**
 * Adds the mark to the selection, or removes it when the whole selection has it.
 * A collapsed caret keeps the change for the next typed text.
 */
export function toggleMark(root: HTMLElement, name: MarkName): boolean {
    const range = editorRange(root);
    if (!range) return false;
    if (range.collapsed) {
        togglePendingMark(root, range, name);
        return true;
    }
    const active = isMarkActive(root, name);
    splitRangeEdges(range);
    const segments = selectedSegments(root, range);
    if (!segments.length) return false;
    const spec = MARKS[name];
    for (const segment of segments) {
        if (active) {
            removeMark(segment, name, root);
            continue;
        }
        spec.excludes.forEach((other) => removeMark(segment, other, root));
        if (!markOf(segment, name, root)) wrap(segment, spec.tag);
    }
    tidySegments(root, segments);
    return true;
}

/** Joins split wrappers back together and selects the segments again. */
export function tidySegments(root: HTMLElement, segments: Node[]): void {
    const first = segments[0];
    const last = segments[segments.length - 1];
    if (!first || !last) return;
    const span = root.ownerDocument.createRange();
    span.setStartBefore(first);
    span.setEndAfter(last);
    const common = elementOf(span.commonAncestorContainer);
    const scope =
        (common && blockOf(common, root)) ?? (common && root.contains(common) ? common : root);
    removeEmptyInlines(scope, FORMATTING_SELECTOR);
    mergeSiblings(scope, FORMATTING_SELECTOR);
    selectBetween(first, last);
    scope.normalize();
}

/**
 * Inserts typed text with the pending format applied: removed marks are split
 * away from the caret, added marks and styles wrap the new text.
 */
export function insertWithPendingFormat(root: HTMLElement, text: string): boolean {
    const range = editorRange(root);
    const pending = range && pendingFormat(root, range);
    if (!range || !pending) return false;
    const wanted = MARK_NAMES.filter(
        (name) =>
            !pending.remove.has(name) &&
            (pending.add.has(name) || Boolean(markAtCaret(range, name, root))),
    );
    const removed = [...pending.remove]
        .map((name) => markAtCaret(range, name, root))
        .filter((element): element is Element => Boolean(element));
    const outer = removed.find((element) => removed.every((other) => element.contains(other)));
    const textNode = root.ownerDocument.createTextNode(visibleSpaces(text, textBefore(range)));
    let node: Node = textNode;
    let parent: Node;
    if (outer?.parentNode) {
        splitAt(range.startContainer, range.startOffset, outer);
        parent = outer.parentNode;
    } else {
        parent = elementOf(range.startContainer) ?? root;
    }
    for (const name of wanted) {
        if (insideMark(parent, name, root)) continue;
        const element = root.ownerDocument.createElement(MARKS[name].tag);
        element.append(node);
        node = element;
    }
    if (pending.styles.size) {
        const span = root.ownerDocument.createElement('span');
        pending.styles.forEach((value, property) => span.style.setProperty(property, value));
        span.append(node);
        node = span;
    }
    if (outer?.parentNode) {
        outer.after(node);
        if (!hasContent(outer)) outer.remove();
    } else {
        range.insertNode(node);
    }
    clearPendingFormat(root);
    placeCaret(textNode, text.length);
    return true;
}

/**
 * Text in a new formatting element can end with a space that HTML would collapse,
 * and the browser then drops it on the next keystroke. Such spaces are written as
 * non-breaking spaces; the browser turns them back into plain spaces as typing goes on.
 */
function visibleSpaces(text: string, before: string): string {
    let previous = before;
    let result = '';
    for (const [index, char] of [...text].entries()) {
        const collapses =
            char === ' ' && (!previous || /\s/.test(previous) || index === text.length - 1);
        result += collapses ? '\u00a0' : char;
        previous = char;
    }
    return result;
}

function textBefore(range: Range): string {
    const { startContainer, startOffset } = range;
    return startContainer instanceof Text && startOffset > 0
        ? startContainer.data.charAt(startOffset - 1)
        : '';
}

function togglePendingMark(root: HTMLElement, range: Range, name: MarkName): void {
    const active = isMarkActive(root, name);
    const pending = ensurePendingFormat(root, range);
    const set = (mark: MarkName, on: boolean): void => {
        const present = Boolean(markAtCaret(range, mark, root));
        pending.add.delete(mark);
        pending.remove.delete(mark);
        if (on && !present) pending.add.add(mark);
        if (!on && present) pending.remove.add(mark);
    };
    set(name, !active);
    if (!active) MARKS[name].excludes.forEach((other) => set(other, false));
}

function markAtCaret(range: Range, name: MarkName, root: HTMLElement): Element | null {
    const node = nodeAt(range.startContainer, range.startOffset);
    if (node instanceof Element && node !== root && node.matches(MARKS[name].selector)) return node;
    return node === root ? null : ancestorMatching(node, MARKS[name].selector, root);
}

function insideMark(node: Node, name: MarkName, root: HTMLElement): boolean {
    if (node === root || !(node instanceof Element)) return false;
    return node.matches(MARKS[name].selector) || Boolean(markOf(node, name, root));
}

function markOf(node: Node, name: MarkName, root: HTMLElement): Element | null {
    return ancestorMatching(node, MARKS[name].selector, root);
}

function removeMark(node: Node, name: MarkName, root: HTMLElement): void {
    for (let mark = markOf(node, name, root); mark; mark = markOf(node, name, root)) {
        removeAncestor(node, mark);
    }
}

function wrap(node: ChildNode, tag: string): void {
    const element = (node.ownerDocument ?? document).createElement(tag);
    node.before(element);
    element.append(node);
}
