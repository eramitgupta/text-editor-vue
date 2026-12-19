import { clearChecklistItem, toggleList } from '../core';
import { closestElement } from '../utils/dom';

const CHECKLIST_SELECTOR = 'ul[data-erag-checklist="true"]';
const CHECKLIST_ITEM_SELECTOR = 'li[data-erag-checklist-item="true"]';
const CHECKBOX_SELECTOR = 'input[data-erag-checklist-checkbox="true"]';

/** Turns the selection into a checklist, or the checklist at the caret back into paragraphs. */
export function insertChecklist(root: HTMLElement): boolean {
    root.focus({ preventScroll: true });

    const activeList = closestElement(root, 'ul');
    if (activeList?.matches(CHECKLIST_SELECTOR)) {
        checklistItems(activeList).forEach(clearChecklistItem);
        delete activeList.dataset.eragChecklist;
        return toggleList(root, 'ul');
    }

    if (!activeList) toggleList(root, 'ul');

    const list = closestElement(root, 'ul');
    if (!list) return false;

    list.dataset.eragChecklist = 'true';
    checklistItems(list).forEach(prepareChecklistItem);
    focusChecklistItem(closestElement(root, 'li') ?? checklistItems(list)[0] ?? null);

    return true;
}

export function handleChecklistKeydown(root: HTMLElement, event: KeyboardEvent): boolean {
    if (event.key !== 'Enter' || event.shiftKey) return false;

    const item = closestElement(root, 'li');
    const list = item?.closest<HTMLUListElement>(CHECKLIST_SELECTOR);
    if (!item || !list || !item.matches(CHECKLIST_ITEM_SELECTOR)) return false;

    event.preventDefault();

    if (!checklistItemText(item)) {
        exitChecklist(list, item);
        return true;
    }

    const nextItem = createChecklistItem(root.ownerDocument);
    item.after(nextItem);
    focusChecklistItem(nextItem);

    return true;
}

/** The checklist checkbox an event hit, if any. */
export function checklistCheckboxTarget(root: HTMLElement, event: Event): HTMLInputElement | null {
    const target = event.target;
    if (!(target instanceof HTMLInputElement) || !target.matches(CHECKBOX_SELECTOR)) return null;
    return root.contains(target) ? target : null;
}

/** Flips a checklist box. The attribute is the saved state, so the new state comes from it. */
export function toggleChecklistCheckbox(checkbox: HTMLInputElement): void {
    const checked = !checkbox.hasAttribute('checked');
    checkbox.checked = checked;
    checkbox.toggleAttribute('checked', checked);
}

export function isChecklistActive(): boolean {
    const current = window.getSelection()?.anchorNode;
    const element = current instanceof Element ? current : current?.parentElement;

    return Boolean(element?.closest(CHECKLIST_SELECTOR));
}

function checklistItems(list: HTMLUListElement): HTMLLIElement[] {
    return [...list.children].filter(
        (child): child is HTMLLIElement => child instanceof HTMLLIElement,
    );
}

function prepareChecklistItem(item: HTMLLIElement): void {
    item.dataset.eragChecklistItem = 'true';

    if (item.querySelector(`:scope > ${CHECKBOX_SELECTOR}`)) return;

    const checkbox = item.ownerDocument.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.contentEditable = 'false';
    checkbox.dataset.eragChecklistCheckbox = 'true';
    item.prepend(checkbox, item.ownerDocument.createTextNode('\u00a0'));
}

function createChecklistItem(documentNode: Document): HTMLLIElement {
    const item = documentNode.createElement('li');
    item.dataset.eragChecklistItem = 'true';
    prepareChecklistItem(item);

    return item;
}

function checklistItemText(item: HTMLLIElement): string {
    const clone = item.cloneNode(true) as HTMLLIElement;
    clone.querySelectorAll(CHECKBOX_SELECTOR).forEach((checkbox) => checkbox.remove());

    return (clone.textContent ?? '').replace(/\u00a0/g, ' ').trim();
}

function exitChecklist(list: HTMLUListElement, item: HTMLLIElement): void {
    const paragraph = list.ownerDocument.createElement('p');
    paragraph.append(list.ownerDocument.createElement('br'));
    list.after(paragraph);
    item.remove();

    if (!checklistItems(list).length) list.remove();

    setCaret(paragraph, 0);
}

function focusChecklistItem(item: HTMLLIElement | null): void {
    if (!item) return;

    prepareChecklistItem(item);
    const checkbox = item.querySelector<HTMLInputElement>(`:scope > ${CHECKBOX_SELECTOR}`);
    let text = checkbox?.nextSibling;
    if (!(text instanceof Text)) {
        text = item.ownerDocument.createTextNode('\u00a0');
        checkbox?.after(text);
    }

    setCaret(text, text.textContent?.length ?? 0);
}

function setCaret(node: Node, offset: number): void {
    const documentNode = node.ownerDocument;
    if (!documentNode) return;

    const selection = documentNode.defaultView?.getSelection();
    if (!selection) return;

    const range = documentNode.createRange();
    range.setStart(node, offset);
    range.collapse(true);
    selection.removeAllRanges();
    selection.addRange(range);
}
