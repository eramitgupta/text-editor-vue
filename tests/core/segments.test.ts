import { describe, expect, it } from 'vitest';
import { nodeAt, selectedBlocks, selectedSegments, splitRangeEdges } from '../../src/core/segments';
import { editorRange } from '../../src/core/selection';
import { mount } from '../helpers/editor';

function rangeOf(root: HTMLElement): Range {
    const range = editorRange(root);
    if (!range) throw new Error('no range');
    return range;
}

function describeNodes(nodes: Node[]): string[] {
    return nodes.map((node) =>
        node instanceof Element ? `<${node.localName}>` : (node.textContent ?? ''),
    );
}

describe('splitRangeEdges', () => {
    it('splits the end edge of a range inside one text node', () => {
        const root = mount('<p>[ab]cd</p>');
        const range = rangeOf(root);
        splitRangeEdges(range);
        const paragraph = root.querySelector('p') as HTMLElement;
        expect([...paragraph.childNodes].map((node) => node.textContent)).toEqual(['ab', 'cd']);
        expect(range.startContainer).toBe(paragraph.firstChild);
        expect(range.endContainer).toBe(paragraph.firstChild);
        expect(range.toString()).toBe('ab');
    });

    it('splits both edges across text nodes', () => {
        const root = mount('<p>a[b</p><p>c]d</p>');
        const range = rangeOf(root);
        splitRangeEdges(range);
        const [first, second] = root.querySelectorAll('p');
        expect([...(first?.childNodes ?? [])].map((node) => node.textContent)).toEqual(['a', 'b']);
        expect([...(second?.childNodes ?? [])].map((node) => node.textContent)).toEqual(['c', 'd']);
        expect(range.toString()).toBe('bc');
        expect(range.startOffset).toBe(0);
        expect(range.endContainer).toBe(second?.firstChild);
    });

    it('leaves edges that already sit on node boundaries', () => {
        const root = mount('<p>[abc]</p>');
        const range = rangeOf(root);
        splitRangeEdges(range);
        expect(root.querySelector('p')?.childNodes.length).toBe(1);
        expect(range.toString()).toBe('abc');
    });
});

describe('selectedSegments', () => {
    it('returns the text node when the range is inside it', () => {
        const root = mount('<p>a[bc]d</p>');
        expect(describeNodes(selectedSegments(root, rangeOf(root)))).toEqual(['abcd']);
    });

    it('returns nothing for a collapsed range at the end of a text node', () => {
        const root = mount('<p>abc|</p>');
        expect(selectedSegments(root, rangeOf(root))).toEqual([]);
    });

    it('returns the text nodes across inline elements in order', () => {
        const root = mount('<p>[a<strong>b</strong>c]</p>');
        expect(describeNodes(selectedSegments(root, rangeOf(root)))).toEqual(['a', 'b', 'c']);
    });

    it('returns atoms as whole elements', () => {
        const root = mount('<p>[a<span contenteditable="false">@x</span>b]</p>');
        const segments = selectedSegments(root, rangeOf(root));
        expect(segments).toContain(root.querySelector('span'));
    });

    it('does not return the text inside an atom', () => {
        const root = mount('<p>[a<span contenteditable="false">@x</span>b]</p>');
        expect(describeNodes(selectedSegments(root, rangeOf(root)))).toEqual(['a', '<span>', 'b']);
    });

    it('skips text the range only touches at its edges', () => {
        const root = mount('<p>ab[</p><p>cd]</p>');
        expect(describeNodes(selectedSegments(root, rangeOf(root)))).toEqual(['cd']);
    });

    it('skips whitespace that only lays out the source', () => {
        const root = mount('<ul>\n<li>[a</li>\n<li>b]</li>\n</ul>');
        expect(describeNodes(selectedSegments(root, rangeOf(root)))).toEqual(['a', 'b']);
    });

    it('keeps whitespace between inline content', () => {
        const root = mount('<p>[<em>a</em> <em>b</em>]</p>');
        expect(describeNodes(selectedSegments(root, rangeOf(root)))).toEqual(['a', ' ', 'b']);
    });
});

describe('selectedBlocks', () => {
    it('returns the block around a caret', () => {
        const root = mount('<p>a|b</p><p>c</p>');
        expect(selectedBlocks(root, rangeOf(root))).toEqual([root.querySelector('p')]);
    });

    it('returns every block the range touches in order', () => {
        const root = mount('<p>a[b</p><h2>c</h2><p>d]e</p><p>f</p>');
        expect(selectedBlocks(root, rangeOf(root)).map((block) => block.localName)).toEqual([
            'p',
            'h2',
            'p',
        ]);
    });

    it('returns the innermost block', () => {
        const root = mount('<ul><li><p>a[b]</p></li></ul>');
        expect(selectedBlocks(root, rangeOf(root))).toEqual([root.querySelector('p')]);
    });

    it('wraps loose text in a paragraph', () => {
        const root = mount('a|b<p>c</p>');
        const blocks = selectedBlocks(root, rangeOf(root));
        expect(root.innerHTML).toBe('<p>ab</p><p>c</p>');
        expect(blocks).toEqual([root.querySelector('p')]);
    });

    it('does not wrap loose text without create', () => {
        const root = mount('a|b<p>c</p>');
        expect(selectedBlocks(root, rangeOf(root), false)).toEqual([]);
        expect(root.innerHTML).toBe('ab<p>c</p>');
    });

    it('counts blocks that hold only a line break', () => {
        const root = mount('<p>[a</p><p><br></p><p>b]</p>');
        const third = root.querySelectorAll('p');
        expect(selectedBlocks(root, rangeOf(root))).toEqual([...third]);
    });

    it('skips a block the range only touches at its edge', () => {
        const root = mount('<p>ab[</p><p>cd]</p>');
        expect(selectedBlocks(root, rangeOf(root))).toEqual([root.querySelectorAll('p')[1]]);
    });
});

describe('nodeAt', () => {
    it('returns a text container itself', () => {
        const root = mount('<p>abc</p>');
        const text = root.querySelector('p')?.firstChild as Text;
        expect(nodeAt(text, 1)).toBe(text);
    });

    it('returns the child at the offset', () => {
        const root = mount('<p><em>a</em><strong>b</strong></p>');
        const paragraph = root.querySelector('p') as HTMLElement;
        expect(nodeAt(paragraph, 1)).toBe(root.querySelector('strong'));
    });

    it('falls back to the child before the offset at the end', () => {
        const root = mount('<p><em>a</em><strong>b</strong></p>');
        const paragraph = root.querySelector('p') as HTMLElement;
        expect(nodeAt(paragraph, 2)).toBe(root.querySelector('strong'));
    });

    it('returns an empty container itself', () => {
        const root = mount('<p></p>');
        const paragraph = root.querySelector('p') as HTMLElement;
        expect(nodeAt(paragraph, 0)).toBe(paragraph);
    });

    it('steps into a block child', () => {
        const root = mount('<p>a</p><p>b</p>');
        expect(nodeAt(root, 1)).toBe(root.querySelectorAll('p')[1]?.firstChild);
    });
});
