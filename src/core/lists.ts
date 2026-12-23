import { fillEmptyBlock, hasContent, isBlock, isolate, markReplaced, renameElement } from './dom';
import { editorRange, keepSelection } from './selection';
import { selectedBlocks } from './segments';

export type ListType = 'ul' | 'ol';

const CHECKLIST_ATTRIBUTE = 'data-erag-checklist';
const CHECKLIST_ITEM_ATTRIBUTE = 'data-erag-checklist-item';
const CHECKBOX_SELECTOR = ':scope > input[data-erag-checklist-checkbox="true"]';
const CELL_SELECTOR = 'td,th,dd,dt,caption,figcaption';

export function listItemOf(node: Node, root: HTMLElement): HTMLLIElement | null {
    const element = node instanceof Element ? node : node.parentElement;
    const item = element?.closest('li');
    return item && root.contains(item) ? item : null;
}

export function isChecklist(list: Element): boolean {
    return list.hasAttribute(CHECKLIST_ATTRIBUTE);
}

/** True when every selected block sits in a list of this type (a checklist is not a bullet list). */
export function isListActive(root: HTMLElement, type: ListType): boolean {
    const range = editorRange(root);
    if (!range) return false;
    const blocks = selectedBlocks(root, range, false);
    return (
        blocks.length > 0 &&
        blocks.every((block) => {
            const list = listItemOf(block, root)?.parentElement;
            return Boolean(list && isListOfType(list, type));
        })
    );
}

/**
 * Wraps the selected blocks in a list. When they already are in a list of this type
 * they leave it; a list of another type changes type.
 */
export function toggleList(root: HTMLElement, type: ListType): boolean {
    const range = editorRange(root);
    if (!range) return false;
    return keepSelection(root, () => {
        const blocks = selectedBlocks(root, range);
        if (!blocks.length) return false;
        const items = blocks.map((block) => listItemOf(block, root));
        if (items.every(Boolean)) {
            const unique = [...new Set(items)] as HTMLLIElement[];
            const lists = [...new Set(unique.map((item) => item.parentElement as HTMLElement))];
            if (lists.every((list) => isListOfType(list, type))) {
                unique.forEach((item) => removeFromList(item, root));
            } else {
                lists.forEach((list) => changeListType(list, type));
            }
            return true;
        }
        wrapInList(
            blocks.filter((block) => !listItemOf(block, root)),
            type,
        );
        return true;
    });
}

/** Moves an item into a list nested in the item before it. */
/** Takes the selected items out of their lists; the rest of each list stays as it was. */
export function unlistSelectedItems(root: HTMLElement): boolean {
    const range = editorRange(root);
    if (!range) return false;
    return keepSelection(root, () => {
        const items = selectedBlocks(root, range)
            .map((block) => listItemOf(block, root))
            .filter((item): item is HTMLLIElement => Boolean(item));
        if (!items.length) return false;
        [...new Set(items)].forEach((item) => removeFromList(item, root));
        return true;
    });
}

export function nestListItem(item: HTMLLIElement): boolean {
    const previous = item.previousElementSibling;
    const list = item.parentElement;
    if (!(previous instanceof HTMLLIElement) || !list) return false;
    let nested = previous.lastElementChild;
    if (!nested || nested.localName !== list.localName) {
        nested = list.cloneNode(false) as HTMLElement;
        nested.removeAttribute('id');
        previous.append(nested);
    }
    nested.append(item);
    return true;
}

/** Moves an item up one level; an item at the top level becomes a paragraph. */
export function liftListItem(item: HTMLLIElement, root: HTMLElement): boolean {
    const list = item.parentElement;
    const parentItem = list?.parentElement;
    if (!list) return false;
    if (!(parentItem instanceof HTMLLIElement)) {
        unlistItem(item);
        return true;
    }
    const following: Node[] = [];
    for (let node = item.nextSibling; node; node = node.nextSibling) following.push(node);
    if (following.some((node) => node instanceof Element)) {
        const nested = list.cloneNode(false) as HTMLElement;
        nested.removeAttribute('id');
        nested.append(...following);
        item.append(nested);
    }
    parentItem.after(item);
    if (!list.querySelector('li')) list.remove();
    return root.contains(item);
}

/** Removes the checkbox a checklist item carries. */
export function clearChecklistItem(item: HTMLLIElement): void {
    item.removeAttribute(CHECKLIST_ITEM_ATTRIBUTE);
    const checkbox = item.querySelector(CHECKBOX_SELECTOR);
    const spacer = checkbox?.nextSibling;
    checkbox?.remove();
    if (spacer instanceof Text && spacer.data.startsWith(' ')) {
        spacer.data = spacer.data.slice(1);
        if (!spacer.data) spacer.remove();
    }
}

function isListOfType(list: Element, type: ListType): boolean {
    return list.localName === type && !(type === 'ul' && isChecklist(list));
}

function removeFromList(item: HTMLLIElement, root: HTMLElement): void {
    while (item.parentElement?.parentElement instanceof HTMLLIElement) liftListItem(item, root);
    unlistItem(item);
}

function changeListType(list: HTMLElement, type: ListType): void {
    if (isChecklist(list)) {
        list.removeAttribute(CHECKLIST_ATTRIBUTE);
        for (const child of list.children) {
            if (child instanceof HTMLLIElement) clearChecklistItem(child);
        }
    }
    if (list.localName !== type) {
        list.style.removeProperty('list-style-type');
        if (!list.style.length) list.removeAttribute('style');
    }
    renameElement(list, type);
}

/** Takes a top-level item out of its list, splitting the list around it. */
function unlistItem(item: HTMLLIElement): void {
    const list = item.parentElement;
    if (!list) return;
    isolate(item, list);
    clearChecklistItem(item);
    list.replaceWith(item);
    if (![...item.children].some(isBlock)) {
        item.removeAttribute('value');
        fillEmptyBlock(renameElement(item, 'p'));
        return;
    }
    const parts: Node[] = [];
    let run: HTMLElement | null = null;
    for (const child of [...item.childNodes]) {
        if (isBlock(child)) {
            run = null;
            parts.push(child);
            continue;
        }
        if (!run) {
            run = item.ownerDocument.createElement('p');
            parts.push(run);
        }
        run.append(child);
    }
    const kept = parts.filter(
        (part) => !(part instanceof HTMLParagraphElement) || hasContent(part),
    );
    const first = kept[0];
    item.replaceWith(...kept);
    if (first instanceof HTMLElement) markReplaced(item, first);
}

/** Puts runs of neighbouring blocks into lists, joining a list of the same kind next to them. */
function wrapInList(blocks: HTMLElement[], type: ListType): void {
    const groups: HTMLElement[][] = [];
    for (const block of blocks) {
        const group = groups[groups.length - 1];
        const previous = group?.[group.length - 1];
        if (group && previous && previous.nextElementSibling === block) group.push(block);
        else groups.push([block]);
    }
    for (const group of groups) {
        const first = group[0];
        if (!first) continue;
        const list = first.ownerDocument.createElement(type);
        if (first.matches(CELL_SELECTOR)) {
            for (const cell of group) {
                const cellList = list.cloneNode(false) as HTMLElement;
                const item = cell.ownerDocument.createElement('li');
                item.append(...cell.childNodes);
                cellList.append(item);
                cell.append(cellList);
            }
            continue;
        }
        first.before(list);
        for (const block of group) {
            if (block.localName === 'p' || block.localName === 'div') {
                list.append(renameElement(block, 'li'));
                continue;
            }
            const item = block.ownerDocument.createElement('li');
            list.append(item);
            item.append(block);
        }
        joinNeighbourLists(list);
    }
}

function joinNeighbourLists(list: HTMLElement): void {
    const previous = list.previousElementSibling;
    if (previous && sameList(previous, list)) {
        previous.append(...list.childNodes);
        list.remove();
        list = previous as HTMLElement;
    }
    const next = list.nextElementSibling;
    if (next && sameList(list, next)) {
        list.append(...next.childNodes);
        next.remove();
    }
}

function sameList(first: Element, second: Element): boolean {
    if (first.localName !== second.localName) return false;
    if (first.attributes.length !== second.attributes.length) return false;
    return [...first.attributes].every(
        (attribute) => second.getAttribute(attribute.name) === attribute.value,
    );
}
