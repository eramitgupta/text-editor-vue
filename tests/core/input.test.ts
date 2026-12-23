import { describe, expect, it } from 'vitest';
import { formatCommandForInput, handleBeforeInput, splitBlock } from '../../src/core/input';
import { ensurePendingFormat } from '../../src/core/pending';
import { editorRange } from '../../src/core/selection';
import { placeCaretAfterAtom } from '../../src/utils/selection';
import { mount } from '../helpers/editor';

/** The root's HTML with the caret marked as `|`. */
function withCaret(root: HTMLElement): string {
    const range = editorRange(root) as Range;
    const marker = document.createTextNode('|');
    range.insertNode(marker);
    const html = root.innerHTML;
    marker.remove();
    return html;
}

function inputEvent(inputType: string, data: string | null = null): InputEvent {
    return new InputEvent('beforeinput', { inputType, data, cancelable: true });
}

describe('formatCommandForInput', () => {
    it.each([
        ['formatBold', 'bold'],
        ['formatItalic', 'italic'],
        ['formatUnderline', 'underline'],
        ['formatStrikeThrough', 'strikethrough'],
        ['formatSuperscript', 'superscript'],
        ['formatSubscript', 'subscript'],
    ])('maps %s to %s', (inputType, command) => {
        expect(formatCommandForInput(inputEvent(inputType))).toBe(command);
    });

    it.each(['insertText', 'formatJustifyCenter', 'deleteContentBackward'])(
        'returns null for %s',
        (inputType) => {
            expect(formatCommandForInput(inputEvent(inputType))).toBeNull();
        },
    );
});

describe('splitBlock', () => {
    it.each([
        ['<p>a|b</p>', '<p>a</p><p>|b</p>'],
        ['<p>ab|</p>', '<p>ab</p><p>|<br></p>'],
        ['<p>|ab</p>', '<p><br></p><p>|ab</p>'],
        ['<p><b>a|b</b></p>', '<p><b>a</b></p><p><b>|b</b></p>'],
        ['<p>a[b]c</p>', '<p>a</p><p>|c</p>'],
    ])('splits a paragraph: %s', (html, expected) => {
        const root = mount(html);
        expect(splitBlock(root)).toBe(true);
        expect(withCaret(root)).toBe(expected);
    });

    it('keeps the heading type when splitting inside a heading', () => {
        const root = mount('<h1>a|b</h1>');
        splitBlock(root);
        expect(withCaret(root)).toBe('<h1>a</h1><h1>|b</h1>');
    });

    it.each(['h1', 'pre', 'blockquote'])('starts a paragraph after the end of a %s', (tag) => {
        const root = mount(`<${tag}>ab|</${tag}>`);
        splitBlock(root);
        expect(withCaret(root)).toBe(`<${tag}>ab</${tag}><p>|<br></p>`);
    });

    it.each([
        ['<ul><li>a|b</li></ul>', '<ul><li>a</li><li>|b</li></ul>'],
        ['<ul><li>ab|</li></ul>', '<ul><li>ab</li><li>|<br></li></ul>'],
        ['<ul><li><p>a|b</p></li></ul>', '<ul><li><p>a</p></li><li><p>|b</p></li></ul>'],
    ])('splits a list item: %s', (html, expected) => {
        const root = mount(html);
        splitBlock(root);
        expect(withCaret(root)).toBe(expected);
    });

    it('lifts an empty list item out of the list', () => {
        const root = mount('<ul><li>a</li><li>|<br></li></ul>');
        expect(splitBlock(root)).toBe(true);
        expect(withCaret(root)).toBe('<ul><li>a</li></ul><p>|<br></p>');
    });

    it('splits the list when lifting an empty middle item', () => {
        const root = mount('<ul><li>a</li><li>|<br></li><li>c</li></ul>');
        splitBlock(root);
        expect(withCaret(root)).toBe('<ul><li>a</li></ul><p>|<br></p><ul><li>c</li></ul>');
    });

    it('adds a line break inside a table cell', () => {
        const root = mount('<table><tbody><tr><td>a|b</td></tr></tbody></table>');
        splitBlock(root);
        expect(withCaret(root)).toBe('<table><tbody><tr><td>a<br>|b</td></tr></tbody></table>');
    });

    it('adds a second line break at the end of a cell so the new line shows', () => {
        const root = mount('<table><tbody><tr><td>ab|</td></tr></tbody></table>');
        splitBlock(root);
        expect(withCaret(root)).toBe('<table><tbody><tr><td>ab<br>|<br></td></tr></tbody></table>');
    });

    it('inserts two paragraphs in an empty root', () => {
        const root = mount('|');
        splitBlock(root);
        expect(withCaret(root)).toBe('<p><br></p><p>|<br></p>');
    });

    it('wraps loose text in a paragraph before splitting', () => {
        const root = mount('ab|');
        splitBlock(root);
        expect(withCaret(root)).toBe('<p>ab</p><p>|<br></p>');
    });

    it('puts the caret before an atom that starts the new block', () => {
        const root = mount('<p>a|<span contenteditable="false">x</span></p>');
        splitBlock(root);
        expect(withCaret(root)).toBe('<p>a</p><p>|<span contenteditable="false">x</span></p>');
    });

    it('returns false without a selection in the editor', () => {
        const root = mount('<p>ab</p>');
        expect(splitBlock(root)).toBe(false);
        expect(root.innerHTML).toBe('<p>ab</p>');
    });
});

describe('handleBeforeInput', () => {
    it('handles Enter itself and cancels the browser input', () => {
        const root = mount('<p>a|b</p>');
        const event = inputEvent('insertParagraph');
        expect(handleBeforeInput(root, event)).toBe(true);
        expect(event.defaultPrevented).toBe(true);
        expect(withCaret(root)).toBe('<p>a</p><p>|b</p>');
    });

    it.each(['deleteContentBackward', 'deleteContentForward', 'deleteWordBackward'])(
        'deletes a selection across paragraphs itself on %s',
        (inputType) => {
            const root = mount('<p>al[pha</p><p>be]ta</p>');
            const event = inputEvent(inputType);
            expect(handleBeforeInput(root, event)).toBe(true);
            expect(event.defaultPrevented).toBe(true);
            expect(root.innerHTML).toBe('<p>alta</p>');
        },
    );

    it('leaves a delete without a selection to the browser', () => {
        const root = mount('<p>a|b</p>');
        const event = inputEvent('deleteContentBackward');
        expect(handleBeforeInput(root, event)).toBe(false);
        expect(event.defaultPrevented).toBe(false);
    });

    it('types over a selection across paragraphs itself', () => {
        const root = mount('<p>al[pha</p><p>be]ta</p>');
        const event = inputEvent('insertText', 'X');
        expect(handleBeforeInput(root, event)).toBe(true);
        expect(event.defaultPrevented).toBe(true);
        expect(root.textContent).toBe('alXta');
    });

    it('leaves ordinary typing in a block to the browser', () => {
        const root = mount('<p>a|b</p>');
        const event = inputEvent('insertText', 'X');
        expect(handleBeforeInput(root, event)).toBe(false);
        expect(event.defaultPrevented).toBe(false);
        expect(root.innerHTML).toBe('<p>ab</p>');
    });

    it('puts text typed loose in the root into a paragraph', () => {
        const root = mount('a|b');
        const event = inputEvent('insertText', 'X');
        expect(handleBeforeInput(root, event)).toBe(true);
        expect(event.defaultPrevented).toBe(true);
        expect(withCaret(root)).toBe('<p>aX|b</p>');
    });

    it('types into a paragraph in an empty root', () => {
        const root = mount('|');
        expect(handleBeforeInput(root, inputEvent('insertText', 'X'))).toBe(true);
        expect(withCaret(root)).toBe('<p>X|</p>');
    });

    it('applies a pending format to typed text', () => {
        const root = mount('<p>a|b</p>');
        ensurePendingFormat(root, editorRange(root) as Range).add.add('italic');
        const event = inputEvent('insertText', 'X');
        expect(handleBeforeInput(root, event)).toBe(true);
        expect(event.defaultPrevented).toBe(true);
        expect(withCaret(root)).toBe('<p>a<em>X|</em>b</p>');
    });

    it.each([
        ['deleteContentBackward', null],
        ['insertText', ''],
        ['insertText', null],
    ])('ignores %s with data %j', (inputType, data) => {
        const root = mount('a|b');
        const event = inputEvent(inputType, data);
        expect(handleBeforeInput(root, event)).toBe(false);
        expect(event.defaultPrevented).toBe(false);
        expect(root.innerHTML).toBe('ab');
    });

    it('ignores typing without a selection in the editor', () => {
        const root = mount('ab');
        expect(handleBeforeInput(root, inputEvent('insertText', 'X'))).toBe(false);
        expect(root.innerHTML).toBe('ab');
    });
});

describe('handleBeforeInput after a mention or merge tag', () => {
    function afterChip(): HTMLElement {
        const root = mount(
            '<p>hi <span contenteditable="false" data-erag-mention="true">@A</span></p>',
        );
        const range = document.createRange();
        placeCaretAfterAtom(range, root.querySelector('span') as HTMLElement);
        document.getSelection()?.removeAllRanges();
        document.getSelection()?.addRange(range);
        return root;
    }

    it('takes the first typed space as the space already added after the chip', () => {
        const root = afterChip();
        const event = inputEvent('insertText', ' ');

        expect(handleBeforeInput(root, event)).toBe(false);

        expect(event.defaultPrevented).toBe(true);
        expect(root.textContent).toBe('hi @A\u00a0');
    });

    it('lets a second space through', () => {
        const root = afterChip();
        handleBeforeInput(root, inputEvent('insertText', ' '));
        const second = inputEvent('insertText', ' ');

        handleBeforeInput(root, second);

        expect(second.defaultPrevented).toBe(false);
    });

    it('lets a space through once other text was typed next to the chip', () => {
        const root = afterChip();
        handleBeforeInput(root, inputEvent('insertText', 'x'));
        const space = inputEvent('insertText', ' ');

        handleBeforeInput(root, space);

        expect(space.defaultPrevented).toBe(false);
    });
});
