import type { TextCountStatistics } from '../types';
import { closestPhrasingBlock, isBlockElement, liftNestedBlocks } from './dom';

const TRANSIENT_CONTENT_SELECTOR = '[data-erag-transient="true"]';

export function getPersistentHtml(root: HTMLElement): string {
    if (!root.querySelector(TRANSIENT_CONTENT_SELECTOR)) return root.innerHTML;
    const clone = root.cloneNode(true) as HTMLElement;
    clone.querySelectorAll(TRANSIENT_CONTENT_SELECTOR).forEach((element) => element.remove());
    return clone.innerHTML;
}

/** Elements that start a new line, the places `innerText` would put a line break. */
const LINE_BREAK_ELEMENTS = new Set([
    'address',
    'article',
    'aside',
    'blockquote',
    'br',
    'caption',
    'dd',
    'details',
    'div',
    'dl',
    'dt',
    'figcaption',
    'figure',
    'footer',
    'h1',
    'h2',
    'h3',
    'h4',
    'h5',
    'h6',
    'header',
    'hr',
    'li',
    'ol',
    'p',
    'pre',
    'section',
    'summary',
    'table',
    'tbody',
    'td',
    'tfoot',
    'th',
    'thead',
    'tr',
    'ul',
]);

/**
 * The content's text, read from the DOM tree without layout, so it stays fast in long documents
 * (`innerText` lays out the whole page on every call). `text` matches `textContent`; `lines` also
 * breaks at every block, so words in separate blocks are not joined. Transient UI is left out.
 */
function readContentText(root: HTMLElement): { text: string; lines: string } {
    const text: string[] = [];
    const lines: string[] = [];
    const walker = root.ownerDocument.createTreeWalker(
        root,
        NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT,
        {
            acceptNode: (node) =>
                node.nodeType === Node.ELEMENT_NODE &&
                (node as Element).getAttribute('data-erag-transient') === 'true'
                    ? NodeFilter.FILTER_REJECT
                    : NodeFilter.FILTER_ACCEPT,
        },
    );
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (node.nodeType === Node.TEXT_NODE) {
            const data = (node as Text).data;
            text.push(data);
            lines.push(data);
        } else if (LINE_BREAK_ELEMENTS.has((node as Element).localName)) lines.push('\n');
    }
    return { text: text.join(''), lines: lines.join('') };
}

export function getPersistentText(root: HTMLElement): string {
    return readContentText(root).text;
}

function countWords(lines: string): number {
    const words = lines.trim();
    return words ? words.split(/\s+/u).length : 0;
}

/** Words and characters for the status bar. Characters leave out surrounding space. */
export function getTextCounts(root: HTMLElement): { words: number; characters: number } {
    const { text, lines } = readContentText(root);
    return { words: countWords(lines), characters: text.replace(/\u00a0/g, ' ').trim().length };
}

/** Detailed counts of the whole content, using the same text as the status bar. */
export function getDetailedContentCounts(root: HTMLElement): TextCountStatistics {
    const { text, lines } = readContentText(root);
    const plain = text.replace(/\u00a0/g, ' ').trim();
    return {
        words: countWords(lines),
        charactersWithoutSpaces: plain.replace(/\s/gu, '').length,
        characters: plain.length,
    };
}
export function getDetailedTextCounts(value: string): TextCountStatistics {
    const text = value.replace(/\u00a0/g, ' ');
    const trimmed = text.trim();
    return {
        words: trimmed ? trimmed.split(/\s+/u).length : 0,
        charactersWithoutSpaces: text.replace(/\s/gu, '').length,
        characters: text.length,
    };
}
export function escapeHtml(value: string): string {
    const element = document.createElement('div');
    element.textContent = value;
    return element.innerHTML;
}
export function insertAtSelection(root: HTMLElement, html: string): boolean {
    const selection = root.ownerDocument.defaultView?.getSelection();
    if (!selection) return false;
    const selectedRange = selection.rangeCount ? selection.getRangeAt(0) : null;
    const range =
        selectedRange && root.contains(selectedRange.commonAncestorContainer)
            ? selectedRange
            : createRangeAtEnd(root);

    root.focus({ preventScroll: true });
    range.deleteContents();
    caretIntoEmptyParagraph(range, root);
    const fragment = range.createContextualFragment(html);
    const last = fragment.lastChild;
    const host = [...fragment.childNodes].some(isBlockElement)
        ? closestPhrasingBlock(range.startContainer, root)
        : null;
    if (host) {
        const tail = document.createRange();
        tail.setStart(range.startContainer, range.startOffset);
        tail.setEnd(host, host.childNodes.length);
        host.append(fragment, tail.extractContents());
        liftNestedBlocks(host);
    } else range.insertNode(fragment);
    if (last) {
        placeCaretAfter(range, last);
        selection.removeAllRanges();
        selection.addRange(range);
    }
    return true;
}

function placeCaretAfter(range: Range, node: Node): void {
    if (isBlockElement(node) && !node.matches('hr,table,ul,ol,dl')) {
        const end =
            node.lastChild instanceof HTMLBRElement
                ? node.childNodes.length - 1
                : node.childNodes.length;
        range.setStart(node, end);
    } else range.setStartAfter(node);
    range.collapse(true);
}

function createRangeAtEnd(root: HTMLElement): Range {
    const range = root.ownerDocument.createRange();
    range.selectNodeContents(root);
    range.collapse(false);
    return range;
}

/**
 * A caret between blocks next to an empty paragraph moves into it, so what is
 * inserted there fills that paragraph instead of adding a second empty one.
 */
function caretIntoEmptyParagraph(range: Range, root: HTMLElement): void {
    if (!range.collapsed || range.startContainer !== root) return;
    const empty = [root.childNodes[range.startOffset], root.childNodes[range.startOffset - 1]].find(
        (node): node is Element =>
            node instanceof Element &&
            node.localName === 'p' &&
            !node.textContent?.trim() &&
            !node.querySelector('img,video,audio,iframe,table,hr,input,[contenteditable="false"]'),
    );
    if (!empty) return;
    range.setStart(empty, 0);
    range.collapse(true);
}

/** Inline formatting that may not wrap blocks. Atoms (mentions, merge tags) are left alone. */
const INLINE_WRAPPER_SELECTOR =
    'a,abbr,b,big,cite,code,em,font,i,mark,q,s,small,span:not([contenteditable="false"]),strike,strong,sub,sup,u';
/** Cells and list items may hold blocks, so a div inside them is kept. */
const DIV_CONTAINER_SELECTOR = 'td,th,li,blockquote,figure';

/**
 * Repairs HTML written in the source view into the structure the editor writes
 * itself: formatting that wraps blocks is split around them, blocks inside a
 * paragraph or heading are lifted out, plain divs become paragraphs, and text
 * loose at the top level gets a paragraph. The browser has already closed any
 * unclosed tags when the HTML was parsed.
 */
export function repairHtmlStructure(html: string, options: { fragment?: boolean } = {}): string {
    const template = document.createElement('template');
    template.innerHTML = html;
    const content = template.content;
    [...content.querySelectorAll(INLINE_WRAPPER_SELECTOR)].reverse().forEach(splitAroundBlocks);
    [...content.querySelectorAll(NESTED_MARK_SELECTOR)].reverse().forEach(unwrapNestedMark);
    [...content.querySelectorAll('div')].reverse().forEach(divToParagraph);
    [...content.querySelectorAll('p,h1,h2,h3,h4,h5,h6,pre')].reverse().forEach(liftNestedBlocks);
    // A pasted fragment of a few words stays inline so it joins the paragraph at the caret.
    if (!options.fragment || [...content.childNodes].some(isBlockElement)) wrapLooseInline(content);
    return template.innerHTML;
}

/** Styles a pasted element keeps; page fonts, sizes, spacing and layout are dropped. */
const PASTED_STYLES = new Set([
    'color',
    'background-color',
    'font-weight',
    'font-style',
    'text-decoration',
    'text-align',
    'list-style-type',
    'margin-left',
]);
const PASTED_SIZE_STYLES = new Set([
    'width',
    'height',
    'border',
    'border-width',
    'border-style',
    'border-color',
    'border-collapse',
    'padding',
]);
const SIZED_ELEMENT_SELECTOR = 'img,video,iframe,table,td,th';

/**
 * Cleans HTML pasted from another page or app: the page's ids, classes, fonts,
 * sizes, default text colour and white background are dropped, comments are
 * removed, and layout divs become paragraphs. The editor's own classes (`erag-`)
 * stay so mentions and merge tags copied inside the editor keep working.
 */
export function cleanPastedHtml(html: string): string {
    const template = document.createElement('template');
    template.innerHTML = html;
    const content = template.content;
    removeComments(content);
    for (const element of [...content.querySelectorAll('*')].reverse()) {
        element.removeAttribute('id');
        keepEditorClasses(element);
        keepPastedStyles(element);
        if (isEmptyWrapper(element)) element.replaceWith(...element.childNodes);
    }
    return repairHtmlStructure(template.innerHTML, { fragment: true });
}

function removeComments(content: DocumentFragment): void {
    const walker = content.ownerDocument.createTreeWalker(content, NodeFilter.SHOW_COMMENT);
    const comments: Node[] = [];
    for (let node = walker.nextNode(); node; node = walker.nextNode()) comments.push(node);
    comments.forEach((comment) => comment.parentNode?.removeChild(comment));
}

function keepEditorClasses(element: Element): void {
    const kept = [...element.classList].filter((name) => name.startsWith('erag-'));
    if (kept.length) element.className = kept.join(' ');
    else element.removeAttribute('class');
}

function keepPastedStyles(element: Element): void {
    if (!(element instanceof HTMLElement) || !element.hasAttribute('style')) return;
    const style = element.style;
    const sized = element.matches(SIZED_ELEMENT_SELECTOR);
    const properties = Array.from({ length: style.length }, (_, index) => style.item(index));
    for (const property of properties) {
        const value = style.getPropertyValue(property);
        const kept =
            (PASTED_STYLES.has(property) || (sized && PASTED_SIZE_STYLES.has(property))) &&
            !(property === 'color' && isDefaultTextColor(value)) &&
            !(property === 'background-color' && isBlankBackground(value));
        if (!kept) style.removeProperty(property);
    }
    if (!style.length) element.removeAttribute('style');
}

/** A span (or a `<b style="font-weight: normal">` page wrapper) that no longer carries anything. */
function isEmptyWrapper(element: Element): boolean {
    if (element.localName === 'span') return !element.attributes.length;
    if (element.localName !== 'b' && element.localName !== 'strong') return false;
    return /^(normal|400)$/.test((element as HTMLElement).style.fontWeight);
}

/** Near-black and dark grey text is a page's default colour, not formatting. */
function isDefaultTextColor(value: string): boolean {
    const rgb = rgbChannels(value);
    if (!rgb) return false;
    return Math.max(...rgb) <= 80 && Math.max(...rgb) - Math.min(...rgb) <= 20;
}

function isBlankBackground(value: string): boolean {
    if (/^(transparent|initial|inherit|none)$/i.test(value.trim())) return true;
    if (/^rgba\(.*,\s*0\s*\)$/i.test(value.trim())) return true;
    const rgb = rgbChannels(value);
    return Boolean(rgb && Math.min(...rgb) >= 245);
}

function rgbChannels(value: string): number[] | null {
    const text = value.trim().toLowerCase();
    const rgb = /^rgba?\((\d+)[,\s]+(\d+)[,\s]+(\d+)/.exec(text);
    if (rgb) return rgb.slice(1, 4).map(Number);
    const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/.exec(text)?.[1];
    if (!hex) return text === 'black' ? [0, 0, 0] : text === 'white' ? [255, 255, 255] : null;
    const full = hex.length === 3 ? [...hex].map((digit) => digit + digit).join('') : hex;
    return [0, 2, 4].map((start) => parseInt(full.slice(start, start + 2), 16));
}

/** Formatting tags the HTML parser can repeat when it reopens an unclosed tag. */
const NESTED_MARK_SELECTOR = 'b,strong,i,em,u,s,strike,sub,sup';

/** `<b><b>text</b></b>` becomes `<b>text</b>`; a tag with its own attributes is kept. */
function unwrapNestedMark(element: Element): void {
    if (element.attributes.length || !element.parentElement?.closest(element.localName)) return;
    element.replaceWith(...element.childNodes);
}

/** `<b>text<ul>…</ul>more</b>` becomes `<b>text</b><ul>…</ul><b>more</b>`. */
function splitAroundBlocks(element: Element): void {
    if (![...element.children].some(isBlockElement)) return;
    const parts: Node[] = [];
    let run: Element | null = null;
    for (const child of [...element.childNodes]) {
        if (isBlockElement(child)) {
            run = null;
            parts.push(child);
            continue;
        }
        if (!run) {
            run = element.cloneNode(false) as Element;
            parts.push(run);
        }
        run.append(child);
    }
    element.replaceWith(...parts.filter((part) => isBlockElement(part) || hasVisibleContent(part)));
}

function divToParagraph(div: Element): void {
    if (div.parentElement?.closest(DIV_CONTAINER_SELECTOR)) return;
    if ([...div.children].some(isBlockElement)) {
        div.replaceWith(...div.childNodes);
        return;
    }
    const paragraph = div.ownerDocument.createElement('p');
    for (const attribute of [...div.attributes])
        paragraph.setAttribute(attribute.name, attribute.value);
    paragraph.append(...div.childNodes);
    div.replaceWith(paragraph);
}

/** Runs of text and inline elements directly in the document are wrapped in paragraphs. */
function wrapLooseInline(content: DocumentFragment): void {
    let run: HTMLParagraphElement | null = null;
    for (const child of [...content.childNodes]) {
        if (isBlockElement(child) || child instanceof Comment) {
            run = null;
            continue;
        }
        if (!run) {
            if (child instanceof Text && !child.data.trim()) continue;
            run = content.ownerDocument.createElement('p');
            child.before(run);
        }
        run.append(child);
    }
}

function hasVisibleContent(node: Node): boolean {
    if (node instanceof Text) return Boolean(node.data.trim());
    return (
        node instanceof Element &&
        (Boolean(node.textContent?.trim()) ||
            Boolean(node.querySelector('img,video,audio,iframe,br,[contenteditable="false"]')))
    );
}

/** `<font size>` values 1 to 7 as CSS font sizes. */
const FONT_TAG_SIZES = [
    '',
    'x-small',
    'small',
    'medium',
    'large',
    'x-large',
    'xx-large',
    'xxx-large',
];

/**
 * Chrome writes a `<font>` tag when it carries a typing style over, such as typing after
 * deleting red text. Each one becomes a `<span>` with the same color, font and size.
 * Returns true when a tag was replaced.
 */
export function replaceFontTags(root: HTMLElement): boolean {
    const fonts = [...root.getElementsByTagName('font')];
    for (const font of fonts) {
        const span = root.ownerDocument.createElement('span');
        span.style.cssText = font.style.cssText;
        const color = font.getAttribute('color');
        if (color) span.style.color = color;
        const face = font.getAttribute('face');
        if (face) span.style.fontFamily = face;
        const size = FONT_TAG_SIZES[Number(font.getAttribute('size'))];
        if (size) span.style.fontSize = size;
        if (!span.style.length) {
            font.replaceWith(...font.childNodes);
            continue;
        }
        span.append(...font.childNodes);
        font.replaceWith(span);
    }
    return fonts.length > 0;
}
