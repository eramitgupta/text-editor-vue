import type { MarkName } from './marks';

/**
 * Formatting chosen with a collapsed caret. Like a stored mark, it waits for the
 * next typed text and is dropped once the caret moves.
 */
export interface PendingFormat {
    node: Node;
    offset: number;
    add: Set<MarkName>;
    remove: Set<MarkName>;
    styles: Map<string, string>;
}

const pendingByRoot = new WeakMap<HTMLElement, PendingFormat>();

/** The pending format for the caret, or null when there is none or the caret moved. */
export function pendingFormat(root: HTMLElement, range: Range | null): PendingFormat | null {
    const pending = pendingByRoot.get(root);
    if (!pending) return null;
    const samePlace =
        range?.collapsed &&
        range.startContainer === pending.node &&
        range.startOffset === pending.offset;
    if (samePlace) return pending;
    pendingByRoot.delete(root);
    return null;
}

export function ensurePendingFormat(root: HTMLElement, range: Range): PendingFormat {
    const current = pendingFormat(root, range);
    if (current) return current;
    const pending: PendingFormat = {
        node: range.startContainer,
        offset: range.startOffset,
        add: new Set(),
        remove: new Set(),
        styles: new Map(),
    };
    pendingByRoot.set(root, pending);
    return pending;
}

export function clearPendingFormat(root: HTMLElement): void {
    pendingByRoot.delete(root);
}
