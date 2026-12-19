/** Elements that hold a line of text. The innermost one around a node is its block. */
const TEXT_BLOCK_SELECTOR =
    'p,h1,h2,h3,h4,h5,h6,pre,li,div,td,th,blockquote,dt,dd,address,figcaption,caption';
/** Elements that start a new block in flow, used to tell inline runs apart. */
const BLOCK_SELECTOR = `${TEXT_BLOCK_SELECTOR},ul,ol,dl,table,thead,tbody,tfoot,tr,hr,figure,section,article,aside,header,footer,nav`;
/** Leaves that count as content even without text. */
const CONTENT_SELECTOR = 'img,video,audio,iframe,input,hr,[contenteditable="false"]';
/** Containers whose own whitespace text only lays out the HTML source. */
export const STRUCTURE_SELECTOR = 'ul,ol,dl,table,thead,tbody,tfoot,tr';
/** Inline wrappers that carry formatting and can be split, joined or removed. */
export const FORMATTING_SELECTOR =
    'a[href],abbr,b,big,cite,code,del,em,font,i,ins,kbd,mark,q,s,small,span:not([contenteditable="false"]),strike,strong,sub,sup,u';

export function isBlock(node: Node | null): node is HTMLElement {
    return node instanceof HTMLElement && node.matches(BLOCK_SELECTOR);
}

export function elementOf(node: Node): Element | null {
    return node instanceof Element ? node : node.parentElement;
}

/** The innermost text block around `node`, or null when the node sits loose in the root. */
export function blockOf(node: Node, root: HTMLElement): HTMLElement | null {
    let element = elementOf(node);
    while (element && element !== root) {
        if (element instanceof HTMLElement && element.matches(TEXT_BLOCK_SELECTOR)) return element;
        element = element.parentElement;
    }
    return null;
}

/** Text left directly in the root is wrapped in a paragraph so block commands can work on it. */
export function ensureBlock(node: Node, root: HTMLElement): HTMLElement | null {
    const block = blockOf(node, root);
    if (block) return block;
    let top: Node | null = node;
    while (top && top.parentNode !== root) top = top.parentNode;
    if (!top || top === root) return null;
    if (isBlock(top)) return top;
    let first = top as ChildNode;
    while (first.previousSibling && !isBlock(first.previousSibling)) first = first.previousSibling;
    let last = top as ChildNode;
    while (last.nextSibling && !isBlock(last.nextSibling)) last = last.nextSibling;
    const paragraph = root.ownerDocument.createElement('p');
    first.before(paragraph);
    let current: Node | null = first;
    while (current) {
        const next: Node | null = current === last ? null : current.nextSibling;
        paragraph.append(current);
        current = next;
    }
    return paragraph;
}

export function hasContent(node: Node): boolean {
    if (node instanceof Text) return node.data.length > 0;
    if (node instanceof Element && node.matches(CONTENT_SELECTOR)) return true;
    if (node instanceof Element || node instanceof DocumentFragment) {
        return Boolean(node.textContent) || Boolean(node.querySelector(CONTENT_SELECTOR));
    }
    return false;
}

/** Gives an empty block a line break so the caret can sit in it. */
export function fillEmptyBlock(block: HTMLElement): void {
    if (!hasContent(block) && !block.querySelector('br'))
        block.append(document.createElement('br'));
}

export function unwrap(element: Element): void {
    element.replaceWith(...element.childNodes);
}

/** Moves the children of `element` into a new element named `tag` that takes its place. */
export function renameElement(element: HTMLElement, tag: string): HTMLElement {
    if (element.localName === tag) return element;
    const renamed = element.ownerDocument.createElement(tag);
    for (const attribute of element.attributes)
        renamed.setAttribute(attribute.name, attribute.value);
    renamed.append(...element.childNodes);
    element.replaceWith(renamed);
    markReplaced(element, renamed);
    return renamed;
}

/** Records that `replacement` took the place of `node`, so a saved selection can follow it. */
export function markReplaced(node: Node, replacement: HTMLElement): void {
    renamedElements.set(node, replacement);
}

const renamedElements = new WeakMap<Node, HTMLElement>();

/** The element that took the place of a renamed one, followed to the latest rename. */
export function currentNode(node: Node): Node {
    let current = node;
    for (let next = renamedElements.get(current); next; next = renamedElements.get(current))
        current = next;
    return current;
}

/**
 * Splits `ancestor` so it holds only the branch that leads to `node`: what comes
 * before and after moves into copies of `ancestor` placed beside it.
 */
export function isolate(node: Node, ancestor: Element): void {
    const document = ancestor.ownerDocument;
    const before = document.createRange();
    before.setStart(ancestor, 0);
    before.setEndBefore(topChild(node, ancestor));
    moveOut(before, ancestor, 'before');
    const after = document.createRange();
    after.setStartAfter(topChild(node, ancestor));
    after.setEnd(ancestor, ancestor.childNodes.length);
    moveOut(after, ancestor, 'after');
}

/** Splits `ancestor` at a caret point; returns the copy that holds what came after it. */
export function splitAt(container: Node, offset: number, ancestor: Element): Element | null {
    const range = ancestor.ownerDocument.createRange();
    range.setStart(container, offset);
    range.setEnd(ancestor, ancestor.childNodes.length);
    return moveOut(range, ancestor, 'after');
}

function topChild(node: Node, ancestor: Element): Node {
    let current = node;
    while (current.parentNode && current.parentNode !== ancestor) current = current.parentNode;
    return current;
}

function moveOut(range: Range, ancestor: Element, side: 'before' | 'after'): Element | null {
    if (range.collapsed) return null;
    const part = range.extractContents();
    const kept = ancestor.matches(STRUCTURE_SELECTOR)
        ? [...part.childNodes].some((child) => child instanceof Element)
        : hasContent(part) || Boolean(part.querySelector('br'));
    if (!kept) return null;
    const copy = ancestor.cloneNode(false) as Element;
    copy.removeAttribute('id');
    copy.append(part);
    if (side === 'before') ancestor.before(copy);
    else ancestor.after(copy);
    return copy;
}

/** The innermost ancestor of `node` below `limit` that matches `selector`. */
export function ancestorMatching(node: Node, selector: string, limit: Node): Element | null {
    let element = node.parentElement;
    while (element && element !== limit && limit.contains(element)) {
        if (element.matches(selector)) return element;
        element = element.parentElement;
    }
    return null;
}

/** Takes `node` out of `ancestor`: the path between them is split so only `node` leaves it. */
export function removeAncestor(node: Node, ancestor: Element): void {
    for (let element = node.parentElement; element; element = element.parentElement) {
        isolate(node, element);
        if (element === ancestor) break;
    }
    unwrap(ancestor);
}

/** Removes inline wrappers left empty by a split or a delete. */
export function removeEmptyInlines(container: Element, selector: string): void {
    for (const element of [...container.querySelectorAll(selector)].reverse()) {
        if (!hasContent(element)) element.remove();
    }
}

/** Joins neighbouring elements with the same tag and attributes, such as `<strong>a</strong><strong>b</strong>`. */
export function mergeSiblings(container: Element, selector: string): void {
    for (const element of container.querySelectorAll(selector)) {
        if (!element.isConnected) continue;
        let next = element.nextSibling;
        while (next instanceof Element && sameElement(element, next)) {
            element.append(...next.childNodes);
            next.remove();
            next = element.nextSibling;
        }
    }
}

function sameElement(first: Element, second: Element): boolean {
    if (first.localName !== second.localName) return false;
    if (first.attributes.length !== second.attributes.length) return false;
    return [...first.attributes].every(
        (attribute) => second.getAttribute(attribute.name) === attribute.value,
    );
}
