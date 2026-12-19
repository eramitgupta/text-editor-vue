import { FORMATTING_SELECTOR, ancestorMatching, removeAncestor, renameElement } from './dom';
import { unlink } from './links';
import { listItemOf } from './lists';
import { tidySegments } from './marks';
import { clearPendingFormat } from './pending';
import { editorRange, keepSelection } from './selection';
import { selectedBlocks, selectedSegments, splitRangeEdges } from './segments';

/** Links are removed whole by `unlink`, not split around the selection. */
const CLEARED_INLINE_SELECTOR = FORMATTING_SELECTOR.replace('a[href],', '');
const CLEARED_BLOCK_SELECTOR = 'h1,h2,h3,h4,h5,h6,pre,blockquote';

/**
 * Removes inline formatting and links from the selection and turns headings, quotes
 * and preformatted text back into paragraphs. List items stay in their list.
 */
export function clearFormatting(root: HTMLElement): boolean {
    const range = editorRange(root);
    if (!range) return false;
    let changed = false;
    clearPendingFormat(root);
    if (!range.collapsed) {
        splitRangeEdges(range);
        const segments = selectedSegments(root, range);
        for (const segment of segments) {
            for (
                let wrapper = ancestorMatching(segment, CLEARED_INLINE_SELECTOR, root);
                wrapper;
                wrapper = ancestorMatching(segment, CLEARED_INLINE_SELECTOR, root)
            ) {
                removeAncestor(segment, wrapper);
                changed = true;
            }
        }
        tidySegments(root, segments);
    }
    changed = unlink(root) || changed;
    const blocksChanged = keepSelection(root, () => {
        const current = editorRange(root);
        if (!current) return false;
        const blocks = selectedBlocks(root, current).filter(
            (block) => block.matches(CLEARED_BLOCK_SELECTOR) && !listItemOf(block, root),
        );
        blocks.forEach((block) => renameElement(block, 'p'));
        return blocks.length > 0;
    });
    return blocksChanged || changed;
}
