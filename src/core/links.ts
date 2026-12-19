import { elementOf, unwrap } from './dom';
import { editorRange, keepSelection } from './selection';

/** Removes every link the selection touches, keeping the linked text. */
export function unlink(root: HTMLElement): boolean {
    const range = editorRange(root);
    if (!range) return false;
    const anchors = new Set<Element>();
    const add = (node: Node): void => {
        const anchor = elementOf(node)?.closest('a[href]');
        if (anchor && root.contains(anchor)) anchors.add(anchor);
    };
    add(range.startContainer);
    add(range.endContainer);
    if (!range.collapsed) {
        root.querySelectorAll('a[href]').forEach((anchor) => {
            if (range.intersectsNode(anchor)) anchors.add(anchor);
        });
    }
    if (!anchors.size) return false;
    keepSelection(root, () => anchors.forEach(unwrap));
    return true;
}
