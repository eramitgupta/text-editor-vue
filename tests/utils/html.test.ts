import { describe, expect, it, vi } from 'vitest';
import {
    cleanPastedHtml,
    escapeHtml,
    getDetailedTextCounts,
    getPersistentHtml,
    getPersistentText,
    getTextCounts,
    insertAtSelection,
    repairHtmlStructure,
    replaceFontTags,
} from '../../src/utils/html';
import { caretAt, mount, selectedText } from '../helpers/editor';

const TRANSIENT = '<span data-erag-transient="true">ghost</span>';

describe('getPersistentHtml', () => {
    it('returns the HTML as is when nothing is transient', () => {
        const root = mount('<p>a <b>b</b></p>');
        expect(getPersistentHtml(root)).toBe('<p>a <b>b</b></p>');
    });

    it('drops transient elements without touching the live DOM', () => {
        const root = mount(`<p>keep${TRANSIENT}</p>`);
        expect(getPersistentHtml(root)).toBe('<p>keep</p>');
        expect(root.innerHTML).toBe(`<p>keep${TRANSIENT}</p>`);
    });
});

describe('getPersistentText', () => {
    it('returns the text content', () => {
        expect(getPersistentText(mount('<p>a</p><p>b</p>'))).toBe('ab');
    });

    it('leaves out transient text', () => {
        expect(getPersistentText(mount(`<p>keep${TRANSIENT}</p>`))).toBe('keep');
    });
});

describe('getTextCounts', () => {
    it('keeps words in separate blocks apart', () => {
        expect(getTextCounts(mount('<p>one</p><p>two</p><ul><li>three</li></ul>')).words).toBe(3);
        expect(getTextCounts(mount('<p>one<br>two</p>')).words).toBe(2);
        expect(
            getTextCounts(mount('<table><tbody><tr><td>a</td><td>b</td></tr></tbody></table>'))
                .words,
        ).toBe(2);
    });

    it('leaves out transient text', () => {
        expect(getTextCounts(mount(`<p>keep${TRANSIENT}</p>`))).toEqual({
            words: 1,
            characters: 4,
        });
    });

    it('does not read innerText, which lays out the whole page', () => {
        const root = mount('<p>one two</p>');
        const innerText = vi.spyOn(HTMLElement.prototype, 'innerText', 'get');
        getTextCounts(root);
        expect(innerText).not.toHaveBeenCalled();
        innerText.mockRestore();
    });

    it('counts words and characters', () => {
        expect(getTextCounts(mount('<p>hello  big world</p>'))).toEqual({
            words: 3,
            characters: 16,
        });
    });

    it('returns zeros for empty content', () => {
        expect(getTextCounts(mount('<p> </p>'))).toEqual({ words: 0, characters: 0 });
    });

    it('treats non-breaking spaces as spaces when trimming characters', () => {
        expect(getTextCounts(mount('<p> ab </p>')).characters).toBe(2);
    });
});

describe('getDetailedTextCounts', () => {
    it.each([
        ['', { words: 0, charactersWithoutSpaces: 0, characters: 0 }],
        ['   ', { words: 0, charactersWithoutSpaces: 0, characters: 3 }],
        ['one two  three', { words: 3, charactersWithoutSpaces: 11, characters: 14 }],
        ['a b\nc', { words: 3, charactersWithoutSpaces: 3, characters: 5 }],
    ])('counts %j', (value, expected) => {
        expect(getDetailedTextCounts(value)).toEqual(expected);
    });
});

describe('escapeHtml', () => {
    it('escapes markup characters', () => {
        expect(escapeHtml('<b>"a" & \'b\'</b>')).toBe('&lt;b&gt;"a" &amp; \'b\'&lt;/b&gt;');
    });
});

describe('insertAtSelection', () => {
    it('inserts inline HTML at the caret and puts the caret after it', () => {
        const root = mount('<p>ab|cd</p>');
        expect(insertAtSelection(root, '<b>X</b>')).toBe(true);
        expect(root.innerHTML).toBe('<p>ab<b>X</b>cd</p>');
        const range = document.getSelection()!.getRangeAt(0);
        expect(range.collapsed).toBe(true);
        expect(range.startContainer).toBe(root.firstChild);
        expect(range.startOffset).toBe(2);
    });

    it('replaces the selected text', () => {
        const root = mount('<p>a[bc]d</p>');
        insertAtSelection(root, 'Z');
        expect(root.innerHTML).toBe('<p>aZd</p>');
    });

    it('appends at the end when the selection is outside the editor', () => {
        const outside = mount('<p>out|side</p>');
        const root = document.createElement('div');
        root.contentEditable = 'true';
        root.innerHTML = '<p>end</p>';
        outside.after(root);
        insertAtSelection(root, '<p>new</p>');
        expect(root.innerHTML).toBe('<p>end</p><p>new</p>');
        root.remove();
    });

    it('appends at the end when nothing is selected', () => {
        const root = mount('<p>end</p>');
        document.getSelection()!.removeAllRanges();
        insertAtSelection(root, 'X');
        expect(root.innerHTML).toBe('<p>end</p>X');
    });

    it('splits the paragraph when inserting a block inside it', () => {
        const root = mount('<p>ab|cd</p>');
        insertAtSelection(root, '<ul><li>x</li></ul>');
        expect(root.innerHTML).toBe('<p>ab</p><ul><li>x</li></ul><p>cd</p>');
    });

    it('puts the caret at the end of an inserted paragraph, before a trailing br', () => {
        const root = mount('<div>|</div>');
        insertAtSelection(root, '<p>text<br></p>');
        const paragraph = root.querySelector('p')!;
        const range = document.getSelection()!.getRangeAt(0);
        expect(range.startContainer).toBe(paragraph);
        expect(range.startOffset).toBe(1);
    });

    it('puts the caret after an inserted table', () => {
        const root = mount('<div>|</div>');
        insertAtSelection(root, '<table><tbody><tr><td>c</td></tr></tbody></table>');
        const range = document.getSelection()!.getRangeAt(0);
        expect(range.startContainer).toBe(root.firstChild);
        expect(range.startOffset).toBe(1);
    });

    it('selects nothing new for empty HTML', () => {
        const root = mount('<p>a[b]c</p>');
        expect(insertAtSelection(root, '')).toBe(true);
        expect(root.innerHTML).toBe('<p>ac</p>');
    });

    it('can insert at a caret placed by caretAt', () => {
        const root = mount('<p>ab</p>');
        caretAt(root.firstChild!.firstChild!, 1);
        insertAtSelection(root, '-');
        expect(root.textContent).toBe('a-b');
        expect(selectedText()).toBe('');
    });
});

describe('insertAtSelection next to an empty paragraph', () => {
    it.each([0, 1])(
        'fills the empty paragraph when the caret sits between blocks (offset %i)',
        (offset) => {
            const root = mount('<p><br></p>');
            const range = document.createRange();
            range.setStart(root, offset);
            range.collapse(true);
            document.getSelection()?.removeAllRanges();
            document.getSelection()?.addRange(range);

            insertAtSelection(
                root,
                '<table><tbody><tr><td><br></td></tr></tbody></table><p><br></p>',
            );

            expect(root.innerHTML).toBe(
                '<table><tbody><tr><td><br></td></tr></tbody></table><p><br></p>',
            );
        },
    );
});

describe('repairHtmlStructure', () => {
    it('repairs the broken HTML from the source view report', () => {
        const broken =
            'loose text at start<p>para with <b>unclosed bold</p><p>next para <div>div inside p</div>' +
            '<b> tail<ul><li>item without close<li>second<h2>heading not closed' +
            '<table><tr><td>cell no tbody</td></tr></table>trailing loose text';
        const repaired = repairHtmlStructure(broken);
        const container = document.createElement('div');
        container.innerHTML = repaired;

        const topLevel = [...container.childNodes].map((node) =>
            node instanceof Element ? node.localName : '#text',
        );
        expect(topLevel).not.toContain('#text');
        expect(topLevel).not.toContain('div');
        expect(topLevel).not.toContain('b');
        expect(container.querySelector('p table, h2 table, b ul, b li, b b')).toBeNull();
        expect(container.querySelector('ul')).not.toBeNull();
        expect(container.querySelector('table td')?.textContent).toBe('cell no tbody');
        expect(container.firstElementChild?.outerHTML).toBe('<p>loose text at start</p>');
    });

    it('splits formatting around the blocks it wraps', () => {
        expect(repairHtmlStructure('<b>a<ul><li>x</li></ul>b</b>')).toBe(
            '<p><b>a</b></p><ul><li>x</li></ul><p><b>b</b></p>',
        );
    });

    it('turns a plain div into a paragraph and unwraps a div that holds blocks', () => {
        expect(repairHtmlStructure('<div style="color: red;">a</div><div><p>b</p></div>')).toBe(
            '<p style="color: red;">a</p><p>b</p>',
        );
    });

    it('removes a bold tag repeated inside another bold tag', () => {
        expect(repairHtmlStructure('<p><b><b> tail</b></b> <i>a<i>b</i></i></p>')).toBe(
            '<p><b> tail</b> <i>ab</i></p>',
        );
    });

    it('keeps a repeated tag that has its own style', () => {
        const styled = '<p><b>a<b style="color: red;">b</b></b></p>';
        expect(repairHtmlStructure(styled)).toBe(styled);
    });

    it('lifts a table out of a heading', () => {
        expect(
            repairHtmlStructure('<h2>t<table><tbody><tr><td>c</td></tr></tbody></table></h2>'),
        ).toBe('<h2>t</h2><table><tbody><tr><td>c</td></tr></tbody></table>');
    });

    it('keeps divs inside cells and leaves valid HTML unchanged', () => {
        const valid =
            '<p>a <strong>b</strong></p><table><tbody><tr><td><div>c</div></td></tr></tbody></table>';
        expect(repairHtmlStructure(valid)).toBe(valid);
    });
});

describe('cleanPastedHtml', () => {
    it('drops the page markup a web article brings along', () => {
        const pasted =
            '<!--StartFragment--><div class="article" id="post" style="font-family: Georgia; color: rgb(33, 33, 33); background-color: rgb(255, 255, 255)">' +
            '<p class="lead" style="font-size: 18px; line-height: 1.6">Hello <strong>world</strong></p></div><!--EndFragment-->';
        expect(cleanPastedHtml(pasted)).toBe('<p>Hello <strong>world</strong></p>');
    });

    it('keeps real formatting: a colour, a highlight, alignment', () => {
        expect(
            cleanPastedHtml(
                '<p style="text-align: center;"><span style="color: rgb(255, 0, 0); font-family: Arial">red</span> ' +
                    '<span style="background-color: rgb(255, 255, 0);">mark</span></p>',
            ),
        ).toBe(
            '<p style="text-align: center;"><span style="color: rgb(255, 0, 0);">red</span> ' +
                '<span style="background-color: rgb(255, 255, 0);">mark</span></p>',
        );
    });

    it('keeps a few pasted words inline so they join the paragraph', () => {
        expect(cleanPastedHtml('<span style="font-family: Arial">two <b>words</b></span>')).toBe(
            'two <b>words</b>',
        );
    });

    it('unwraps the normal-weight bold wrapper that some apps add', () => {
        expect(
            cleanPastedHtml(
                '<b style="font-weight: normal" id="docs-internal-guid-1"><p>text</p></b>',
            ),
        ).toBe('<p>text</p>');
    });

    it("keeps the editor's own mention classes", () => {
        const mention =
            '<span class="erag-mention" data-erag-mention="true" contenteditable="false">@Amit</span>';
        expect(cleanPastedHtml(mention)).toBe(mention);
    });

    it('keeps image and table sizes', () => {
        expect(cleanPastedHtml('<img src="a.png" style="width: 120px; font-size: 12px">')).toBe(
            '<img src="a.png" style="width: 120px;">',
        );
    });
});

describe('replaceFontTags', () => {
    it('turns color, face and size into a styled span', () => {
        const root = mount('<p><font color="#ff0000" face="Arial" size="5">red</font></p>');

        expect(replaceFontTags(root)).toBe(true);

        const span = root.querySelector('p > span') as HTMLElement;
        expect(root.querySelector('font')).toBeNull();
        expect(span.style.color).not.toBe('');
        expect(span.style.fontFamily).toBe('Arial');
        expect(span.style.fontSize).toBe('x-large');
        expect(span.textContent).toBe('red');
    });

    it('unwraps a font tag without styles', () => {
        const root = mount('<p>a<font>b</font>c</p>');

        expect(replaceFontTags(root)).toBe(true);

        expect(root.innerHTML).toBe('<p>abc</p>');
    });

    it('reports no change without font tags', () => {
        expect(replaceFontTags(mount('<p>a</p>'))).toBe(false);
    });
});
