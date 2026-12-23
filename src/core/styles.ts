import { isolate, unwrap } from './dom';
import { tidySegments } from './marks';
import { ensurePendingFormat } from './pending';
import { editorRange } from './selection';
import { selectedSegments, splitRangeEdges } from './segments';

export type InlineStyleProperty = 'color' | 'background-color' | 'font-family' | 'font-size';

const STYLE_HOST_SELECTOR = 'span:not([contenteditable="false"]),font';
const FONT_ATTRIBUTES: Partial<Record<InlineStyleProperty, string>> = {
    color: 'color',
    'font-family': 'face',
};

/**
 * Sets an inline style on the selected text, or removes it when `value` is empty.
 * A collapsed caret keeps the style for the next typed text.
 */
export function applyInlineStyle(
    root: HTMLElement,
    property: InlineStyleProperty,
    value: string,
): boolean {
    const range = editorRange(root);
    if (!range) return false;
    if (range.collapsed) {
        const pending = ensurePendingFormat(root, range);
        if (value) pending.styles.set(property, value);
        else pending.styles.delete(property);
        return true;
    }
    splitRangeEdges(range);
    const segments = selectedSegments(root, range);
    if (!segments.length) return false;
    for (const segment of segments) {
        removeStyle(segment, property, root);
        if (value) setStyle(segment, property, value);
    }
    tidySegments(root, segments);
    return true;
}

function setStyle(node: ChildNode, property: InlineStyleProperty, value: string): void {
    const parent = node.parentElement;
    if (parent?.matches('span:not([contenteditable="false"])') && parent.childNodes.length === 1) {
        parent.style.setProperty(property, value);
        return;
    }
    const span = (node.ownerDocument ?? document).createElement('span');
    span.style.setProperty(property, value);
    node.before(span);
    span.append(node);
}

/** Splits every inline ancestor that sets `property` so the node can drop it alone. */
function removeStyle(node: Node, property: InlineStyleProperty, root: HTMLElement): void {
    for (let host = styledAncestor(node, property, root); host;) {
        for (let element = node.parentElement; element; element = element.parentElement) {
            isolate(node, element);
            if (element === host) break;
        }
        stripStyle(host, property);
        host = styledAncestor(node, property, root);
    }
}

function styledAncestor(
    node: Node,
    property: InlineStyleProperty,
    root: HTMLElement,
): HTMLElement | null {
    for (let element = node.parentElement; element && element !== root;) {
        if (element instanceof HTMLElement && element.matches(STYLE_HOST_SELECTOR)) {
            if (hasStyle(element, property)) return element;
        }
        element = element.parentElement;
    }
    return null;
}

function hasStyle(element: HTMLElement, property: InlineStyleProperty): boolean {
    const attribute = FONT_ATTRIBUTES[property];
    if (element.localName === 'font' && attribute && element.hasAttribute(attribute)) return true;
    return Boolean(element.style.getPropertyValue(property));
}

function stripStyle(element: HTMLElement, property: InlineStyleProperty): void {
    element.style.removeProperty(property);
    if (!element.style.length) element.removeAttribute('style');
    const attribute = FONT_ATTRIBUTES[property];
    if (element.localName === 'font' && attribute) element.removeAttribute(attribute);
    if (!element.attributes.length) unwrap(element);
}
