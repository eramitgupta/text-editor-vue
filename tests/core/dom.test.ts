import { describe, expect, it } from 'vitest';
import {
    ancestorMatching,
    blockOf,
    currentNode,
    elementOf,
    ensureBlock,
    fillEmptyBlock,
    FORMATTING_SELECTOR,
    hasContent,
    isBlock,
    isolate,
    markReplaced,
    mergeSiblings,
    removeAncestor,
    removeEmptyInlines,
    renameElement,
    splitAt,
    unwrap,
} from '../../src/core/dom';
import { mount } from '../helpers/editor';

function element(html: string): HTMLElement {
    const template = document.createElement('template');
    template.innerHTML = html;
    return template.content.firstElementChild as HTMLElement;
}

function textOf(root: Node, data: string): Text {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if ((node as Text).data === data) return node as Text;
    }
    throw new Error(`no text node "${data}"`);
}

describe('isBlock', () => {
    it.each([
        '<p></p>',
        '<li></li>',
        '<ul></ul>',
        '<table></table>',
        '<hr>',
        '<section></section>',
    ])('is true for %s', (html) => {
        expect(isBlock(element(html))).toBe(true);
    });

    it.each(['<span></span>', '<strong></strong>', '<a></a>', '<img>'])(
        'is false for %s',
        (html) => {
            expect(isBlock(element(html))).toBe(false);
        },
    );

    it('is false for text and null', () => {
        expect(isBlock(document.createTextNode('a'))).toBe(false);
        expect(isBlock(null)).toBe(false);
    });
});

describe('elementOf', () => {
    it('returns an element itself', () => {
        const paragraph = element('<p>a</p>');
        expect(elementOf(paragraph)).toBe(paragraph);
    });

    it('returns the parent of a text node', () => {
        const paragraph = element('<p>a</p>');
        expect(elementOf(paragraph.firstChild as Text)).toBe(paragraph);
    });

    it('returns null for a detached text node', () => {
        expect(elementOf(document.createTextNode('a'))).toBeNull();
    });
});

describe('blockOf', () => {
    it('finds the innermost text block', () => {
        const root = mount('<ul><li><p><strong>a</strong></p></li></ul>');
        expect(blockOf(textOf(root, 'a'), root)?.localName).toBe('p');
    });

    it('finds a list item', () => {
        const root = mount('<ul><li><em>a</em></li></ul>');
        expect(blockOf(textOf(root, 'a'), root)?.localName).toBe('li');
    });

    it('returns null for text loose in the root', () => {
        const root = mount('<strong>a</strong>');
        expect(blockOf(textOf(root, 'a'), root)).toBeNull();
    });

    it('does not return the root itself', () => {
        const root = mount('a');
        expect(blockOf(root, root)).toBeNull();
    });
});

describe('ensureBlock', () => {
    it('returns an existing block unchanged', () => {
        const root = mount('<p>a</p>');
        expect(ensureBlock(textOf(root, 'a'), root)).toBe(root.firstChild);
        expect(root.innerHTML).toBe('<p>a</p>');
    });

    it('wraps a loose inline run between blocks in a paragraph', () => {
        const root = mount('<p>x</p>a<b>b</b>c<p>y</p>');
        const block = ensureBlock(textOf(root, 'b'), root);
        expect(block?.localName).toBe('p');
        expect(root.innerHTML).toBe('<p>x</p><p>a<b>b</b>c</p><p>y</p>');
    });

    it('returns a top-level non-text block as is', () => {
        const root = mount('<hr>');
        const rule = root.firstChild as Node;
        expect(ensureBlock(rule, root)).toBe(rule);
        expect(root.innerHTML).toBe('<hr>');
    });

    it('returns null for the root and for nodes outside it', () => {
        const root = mount('a');
        expect(ensureBlock(root, root)).toBeNull();
        expect(ensureBlock(document.createTextNode('x'), root)).toBeNull();
    });
});

describe('hasContent', () => {
    it.each([
        ['<p>a</p>', true],
        ['<p><img></p>', true],
        ['<p><span contenteditable="false"></span></p>', true],
        ['<p><br></p>', false],
        ['<p><span></span></p>', false],
        ['<hr>', true],
    ])('%s -> %s', (html, expected) => {
        expect(hasContent(element(html))).toBe(expected);
    });

    it('checks text nodes by length', () => {
        expect(hasContent(document.createTextNode('a'))).toBe(true);
        expect(hasContent(document.createTextNode(''))).toBe(false);
    });

    it('checks document fragments', () => {
        const fragment = document.createDocumentFragment();
        expect(hasContent(fragment)).toBe(false);
        fragment.append('a');
        expect(hasContent(fragment)).toBe(true);
    });

    it('is false for comments', () => {
        expect(hasContent(document.createComment('a'))).toBe(false);
    });
});

describe('fillEmptyBlock', () => {
    it('adds a line break to an empty block', () => {
        const paragraph = element('<p></p>');
        fillEmptyBlock(paragraph);
        expect(paragraph.outerHTML).toBe('<p><br></p>');
    });

    it('leaves a block with content alone', () => {
        const paragraph = element('<p>a</p>');
        fillEmptyBlock(paragraph);
        expect(paragraph.outerHTML).toBe('<p>a</p>');
    });

    it('does not add a second line break', () => {
        const paragraph = element('<p><br></p>');
        fillEmptyBlock(paragraph);
        expect(paragraph.outerHTML).toBe('<p><br></p>');
    });
});

describe('unwrap', () => {
    it('replaces an element with its children', () => {
        const root = mount('<p>a<b>b<i>c</i></b>d</p>');
        unwrap(root.querySelector('b') as Element);
        expect(root.innerHTML).toBe('<p>ab<i>c</i>d</p>');
    });
});

describe('renameElement', () => {
    it('moves children and attributes into a new element', () => {
        const root = mount('<p class="x" style="color: red;">a<b>b</b></p>');
        const paragraph = root.firstChild as HTMLElement;
        const heading = renameElement(paragraph, 'h1');
        expect(root.innerHTML).toBe('<h1 class="x" style="color: red;">a<b>b</b></h1>');
        expect(root.firstChild).toBe(heading);
    });

    it('returns the element when the tag already matches', () => {
        const root = mount('<p>a</p>');
        const paragraph = root.firstChild as HTMLElement;
        expect(renameElement(paragraph, 'p')).toBe(paragraph);
    });

    it('lets currentNode follow the rename', () => {
        const root = mount('<p>a</p>');
        const paragraph = root.firstChild as HTMLElement;
        const heading = renameElement(paragraph, 'h2');
        const pre = renameElement(heading, 'pre');
        expect(currentNode(paragraph)).toBe(pre);
    });
});

describe('markReplaced / currentNode', () => {
    it('returns the node itself when it was never replaced', () => {
        const node = document.createElement('p');
        expect(currentNode(node)).toBe(node);
    });

    it('follows a recorded replacement', () => {
        const node = document.createElement('p');
        const replacement = document.createElement('div');
        markReplaced(node, replacement);
        expect(currentNode(node)).toBe(replacement);
    });
});

describe('isolate', () => {
    it('splits the ancestor around the branch that holds the node', () => {
        const root = mount('<p><b>a</b><i>b</i><u>c</u></p>');
        isolate(textOf(root, 'b'), root.firstChild as Element);
        expect(root.innerHTML).toBe('<p><b>a</b></p><p><i>b</i></p><p><u>c</u></p>');
    });

    it('does not add empty copies at the edges', () => {
        const root = mount('<p><b>a</b><i>b</i></p>');
        isolate(textOf(root, 'a'), root.firstChild as Element);
        expect(root.innerHTML).toBe('<p><b>a</b></p><p><i>b</i></p>');
    });

    it('drops the id from the copies', () => {
        const root = mount('<p id="x"><b>a</b><i>b</i></p>');
        isolate(textOf(root, 'b'), root.firstChild as Element);
        expect(root.innerHTML).toBe('<p><b>a</b></p><p id="x"><i>b</i></p>');
    });

    it('drops list structure copies that hold only layout whitespace', () => {
        const root = mount('<ul>\n<li>a</li>\n<li>b</li>\n</ul>');
        isolate(textOf(root, 'a'), root.firstChild as Element);
        expect(root.innerHTML).toBe('<ul><li>a</li></ul><ul>\n<li>b</li>\n</ul>');
    });
});

describe('splitAt', () => {
    it('splits an ancestor at a caret and returns the second half', () => {
        const root = mount('<p>ab<b>cd</b></p>');
        const after = splitAt(textOf(root, 'cd'), 1, root.firstChild as Element);
        expect(root.innerHTML).toBe('<p>ab<b>c</b></p><p><b>d</b></p>');
        expect(after).toBe(root.lastChild);
    });

    it('returns null at the end of the ancestor', () => {
        const root = mount('<p>ab</p>');
        expect(splitAt(textOf(root, 'ab'), 2, root.firstChild as Element)).toBeNull();
        expect(root.innerHTML).toBe('<p>ab</p>');
    });

    it('keeps a second half that only holds a line break', () => {
        const root = mount('<p>ab<br></p>');
        const after = splitAt(textOf(root, 'ab'), 2, root.firstChild as Element);
        expect(root.innerHTML).toBe('<p>ab</p><p><br></p>');
        expect(after).toBe(root.lastChild);
    });
});

describe('ancestorMatching', () => {
    it('returns the innermost matching ancestor below the limit', () => {
        const root = mount('<p><b><i><b>a</b></i></b></p>');
        const text = textOf(root, 'a');
        expect(ancestorMatching(text, 'b', root)).toBe(text.parentElement);
        expect(ancestorMatching(text, 'i', root)?.localName).toBe('i');
    });

    it('does not look past the limit', () => {
        const root = mount('<b><p>a</p></b>');
        const paragraph = root.querySelector('p') as Element;
        expect(ancestorMatching(textOf(root, 'a'), 'b', paragraph)).toBeNull();
    });

    it('returns null when nothing matches', () => {
        const root = mount('<p>a</p>');
        expect(ancestorMatching(textOf(root, 'a'), 'em', root)).toBeNull();
    });
});

describe('removeAncestor', () => {
    it('takes a node out of an ancestor, splitting the path', () => {
        const root = mount('<p><b>a<i>b</i>c</b></p>');
        removeAncestor(textOf(root, 'b'), root.querySelector('b') as Element);
        expect(root.innerHTML).toBe('<p><b>a</b><i>b</i><b>c</b></p>');
    });

    it('unwraps a direct parent completely when the node is its only child', () => {
        const root = mount('<p><b>a</b></p>');
        removeAncestor(textOf(root, 'a'), root.querySelector('b') as Element);
        expect(root.innerHTML).toBe('<p>a</p>');
    });
});

describe('removeEmptyInlines', () => {
    it('removes empty formatting wrappers, inner ones first', () => {
        const root = mount('<p><b><i></i></b>a<span>b</span><u></u></p>');
        removeEmptyInlines(root, FORMATTING_SELECTOR);
        expect(root.innerHTML).toBe('<p>a<span>b</span></p>');
    });

    it('keeps wrappers that hold content such as an image', () => {
        const root = mount('<p><b><img></b></p>');
        removeEmptyInlines(root, FORMATTING_SELECTOR);
        expect(root.innerHTML).toBe('<p><b><img></b></p>');
    });
});

describe('mergeSiblings', () => {
    it('joins adjacent elements with the same tag and attributes', () => {
        const root = mount('<p><b>a</b><b>b</b><b>c</b></p>');
        mergeSiblings(root, 'b');
        expect(root.innerHTML).toBe('<p><b>abc</b></p>');
    });

    it('does not join elements with different attributes', () => {
        const root = mount('<p><span class="x">a</span><span class="y">b</span></p>');
        mergeSiblings(root, 'span');
        expect(root.innerHTML).toBe('<p><span class="x">a</span><span class="y">b</span></p>');
    });

    it('does not join elements separated by text', () => {
        const root = mount('<p><b>a</b> <b>b</b></p>');
        mergeSiblings(root, 'b');
        expect(root.innerHTML).toBe('<p><b>a</b> <b>b</b></p>');
    });

    it('does not join different tags', () => {
        const root = mount('<p><b>a</b><i>b</i></p>');
        mergeSiblings(root, 'b,i');
        expect(root.innerHTML).toBe('<p><b>a</b><i>b</i></p>');
    });

    it('joins elements with the same attributes in a different order', () => {
        const root = mount('<p><span a="1" b="2">x</span><span b="2" a="1">y</span></p>');
        mergeSiblings(root, 'span');
        expect(root.innerHTML).toBe('<p><span a="1" b="2">xy</span></p>');
    });
});
