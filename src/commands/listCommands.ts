import { isChecklist, toggleList, type ListType } from '../core';
import { closestElement } from '../utils/dom';

/** Sets the marker style of the list at the caret, making a list first when there is none. */
export function setListStyle(root: HTMLElement, type: ListType, style: string): boolean {
    const current = closestElement(root, type);
    const list = current && !isChecklist(current) ? current : null;
    if (!list && !toggleList(root, type)) return false;
    const target = list ?? closestElement(root, type);
    if (!target) return false;
    target.style.listStyleType = style;
    return true;
}
