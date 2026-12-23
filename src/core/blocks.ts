import { removeAncestor, renameElement, unwrap } from './dom';
import { liftListItem, listItemOf, nestListItem } from './lists';
import { editorRange, keepSelection } from './selection';
import { selectedBlocks } from './segments';

export type Alignment = 'left' | 'center' | 'right' | 'justify';

/** Blocks that hold content for a larger structure, so they are never renamed. */
const CONTAINER_BLOCK_SELECTOR = 'li,td,th,dd,dt,caption,figcaption';
const CELL_SELECTOR = 'td,th,dd,dt,caption,figcaption';
const INDENT_STEP = 40;

/** Turns the selected blocks into paragraphs, headings, preformatted text or quotes. */
export function setBlockType(root: HTMLElement, tag: string): boolean {
    const range = editorRange(root);
    if (!range) return false;
    return keepSelection(root, () => {
        const blocks = selectedBlocks(root, range);
        for (const block of blocks) {
            if (!block.matches(CONTAINER_BLOCK_SELECTOR)) renameElement(block, tag);
            else if (tag !== 'p') wrapContents(block, tag);
        }
        return blocks.length > 0;
    });
}

export function blockTypeAt(root: HTMLElement): string | null {
    const range = editorRange(root);
    const block = range ? selectedBlocks(root, range, false)[0] : undefined;
    return block?.localName ?? null;
}

export function setAlignment(root: HTMLElement, alignment: Alignment): boolean {
    const range = editorRange(root);
    if (!range) return false;
    return keepSelection(root, () => {
        const blocks = selectedBlocks(root, range);
        for (const block of blocks) {
            block.removeAttribute('align');
            if (alignment === naturalAlignment(block)) block.style.removeProperty('text-align');
            else block.style.textAlign = alignment;
            if (!block.style.length) block.removeAttribute('style');
        }
        return blocks.length > 0;
    });
}

export function isAlignmentActive(root: HTMLElement, alignment: Alignment): boolean {
    const range = editorRange(root);
    if (!range) return false;
    const blocks = selectedBlocks(root, range, false);
    return blocks.length > 0 && blocks.every((block) => alignmentOf(block) === alignment);
}

/** Sets a style that belongs to whole blocks, such as line height; an empty value removes it. */
export function setBlockStyle(root: HTMLElement, property: string, value: string): boolean {
    const range = editorRange(root);
    if (!range) return false;
    return keepSelection(root, () => {
        const blocks = selectedBlocks(root, range);
        for (const block of blocks) {
            if (value) block.style.setProperty(property, value);
            else block.style.removeProperty(property);
            if (!block.style.length) block.removeAttribute('style');
        }
        return blocks.length > 0;
    });
}

/** List items move into a nested list; other blocks get a larger start margin. */
export function indent(root: HTMLElement): boolean {
    return shiftSelection(root, 1);
}

/** List items move up a level or out of the list; other blocks lose margin or leave a quote. */
export function outdent(root: HTMLElement): boolean {
    return shiftSelection(root, -1);
}

function shiftSelection(root: HTMLElement, direction: 1 | -1): boolean {
    const range = editorRange(root);
    if (!range) return false;
    return keepSelection(root, () => {
        const blocks = selectedBlocks(root, range);
        const items = [...new Set(blocks.map((block) => listItemOf(block, root)))].filter(
            (item): item is HTMLLIElement => Boolean(item),
        );
        let changed = false;
        for (const item of items) {
            changed = (direction > 0 ? nestListItem(item) : liftListItem(item, root)) || changed;
        }
        for (const block of blocks) {
            if (listItemOf(block, root)) continue;
            changed = shiftBlock(root, block, direction) || changed;
        }
        return changed;
    });
}

function shiftBlock(root: HTMLElement, block: HTMLElement, direction: 1 | -1): boolean {
    let target = block;
    if (block.matches(CELL_SELECTOR)) {
        if (direction < 0) return false;
        target = wrapContents(block, 'div');
    }
    const side = isRightToLeft(target) ? 'margin-right' : 'margin-left';
    const current = Number.parseFloat(target.style.getPropertyValue(side)) || 0;
    const next = current + direction * INDENT_STEP;
    if (direction < 0 && current <= 0) return leaveQuote(root, target);
    if (next > 0) target.style.setProperty(side, `${next}px`);
    else target.style.removeProperty(side);
    if (!target.style.length) target.removeAttribute('style');
    if (target.localName === 'div' && !target.attributes.length && target.parentElement !== root)
        unwrap(target);
    return true;
}

/** Older indents wrap blocks in a quote; outdent takes the block out of it. */
function leaveQuote(root: HTMLElement, block: HTMLElement): boolean {
    const quote = block.parentElement?.closest('blockquote');
    if (!quote || !root.contains(quote)) return false;
    removeAncestor(block, quote);
    return true;
}

function wrapContents(block: HTMLElement, tag: string): HTMLElement {
    const wrapper = block.ownerDocument.createElement(tag);
    wrapper.append(...block.childNodes);
    block.append(wrapper);
    return wrapper;
}

function isRightToLeft(element: HTMLElement): boolean {
    return getComputedStyle(element).direction === 'rtl';
}

function naturalAlignment(element: HTMLElement): Alignment {
    return isRightToLeft(element) ? 'right' : 'left';
}

function alignmentOf(block: HTMLElement): Alignment {
    const value = getComputedStyle(block).textAlign;
    if (value.includes('center')) return 'center';
    if (value === 'justify') return 'justify';
    if (value.includes('right')) return 'right';
    if (value.includes('left')) return 'left';
    const rtl = isRightToLeft(block);
    if (value === 'end') return rtl ? 'left' : 'right';
    return rtl ? 'right' : 'left';
}
