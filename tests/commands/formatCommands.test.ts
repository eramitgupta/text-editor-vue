import { describe, expect, it } from 'vitest';
import { mount, selectedText } from '../helpers/editor';
import { executeFormatCommand } from '../../src/commands/formatCommands';

describe('executeFormatCommand', () => {
    it.each([
        ['bold', 'strong'],
        ['italic', 'em'],
        ['underline', 'u'],
        ['strikethrough', 's'],
        ['superscript', 'sup'],
        ['subscript', 'sub'],
        ['inlineCode', 'code'],
    ])('%s wraps the selection in <%s> and unwraps it again', (id, tag) => {
        const root = mount('<p>[ab]</p>');

        expect(executeFormatCommand(root, id)).toBe(true);
        expect(root.innerHTML).toBe(`<p><${tag}>ab</${tag}></p>`);

        expect(executeFormatCommand(root, id)).toBe(true);
        expect(root.innerHTML).toBe('<p>ab</p>');
    });

    it.each([
        ['aligncenter', 'center'],
        ['alignright', 'right'],
        ['alignjustify', 'justify'],
    ])('%s aligns the block %s', (id, alignment) => {
        const root = mount('<p>a|b</p>');

        expect(executeFormatCommand(root, id)).toBe(true);
        expect(root.innerHTML).toBe(`<p style="text-align: ${alignment};">ab</p>`);
    });

    it('alignleft returns the block to the default alignment', () => {
        const root = mount('<p style="text-align: center;">a|b</p>');

        expect(executeFormatCommand(root, 'alignleft')).toBe(true);
        expect(root.innerHTML).toBe('<p>ab</p>');
    });

    it('removeformat clears inline formatting', () => {
        const root = mount('<p><strong><em>[ab]</em></strong></p>');

        expect(executeFormatCommand(root, 'removeformat')).toBe(true);
        expect(root.innerHTML).toBe('<p>ab</p>');
    });

    it.each([
        ['h2', '<h2>ab</h2>'],
        ['blockquote', '<blockquote>ab</blockquote>'],
        [undefined, '<p>ab</p>'],
    ])('formatBlock %s changes the block type', (value, html) => {
        const root = mount('<h3>a|b</h3>');

        expect(executeFormatCommand(root, 'formatBlock', value)).toBe(true);
        expect(root.innerHTML).toBe(html);
    });

    it.each([
        ['fontfamily', 'Arial', 'font-family: Arial;'],
        ['fontsize', '20px', 'font-size: 20px;'],
        ['forecolor', 'red', 'color: red;'],
        ['backcolor', 'yellow', 'background-color: yellow;'],
    ])('%s styles the selection and an empty value removes it', (id, value, style) => {
        const root = mount('<p>[ab]</p>');

        expect(executeFormatCommand(root, id, value)).toBe(true);
        expect(root.innerHTML).toBe(`<p><span style="${style}">ab</span></p>`);

        expect(executeFormatCommand(root, id, '')).toBe(true);
        expect(root.innerHTML).toBe('<p>ab</p>');
    });

    it('lineheight styles the block and an empty value removes it', () => {
        const root = mount('<p>a|b</p>');

        expect(executeFormatCommand(root, 'lineheight', '2')).toBe(true);
        expect(root.innerHTML).toBe('<p style="line-height: 2;">ab</p>');

        expect(executeFormatCommand(root, 'lineheight')).toBe(true);
        expect(root.innerHTML).toBe('<p>ab</p>');
    });

    it('indent and outdent move the block', () => {
        const root = mount('<p>a|b</p>');

        expect(executeFormatCommand(root, 'indent')).toBe(true);
        expect(root.innerHTML).toBe('<p style="margin-left: 40px;">ab</p>');

        expect(executeFormatCommand(root, 'outdent')).toBe(true);
        expect(root.innerHTML).toBe('<p>ab</p>');
    });

    it('selectall selects the whole editor and reports no content change', () => {
        const root = mount('<p>a|b</p><p>cd</p>');

        expect(executeFormatCommand(root, 'selectall')).toBe(false);
        expect(selectedText()).toBe('abcd');
        expect(root.innerHTML).toBe('<p>ab</p><p>cd</p>');
    });

    it('focuses the editor', () => {
        const root = mount('<p>a|b</p>');

        executeFormatCommand(root, 'bold');

        expect(document.activeElement).toBe(root);
    });

    it('returns false for an unknown command', () => {
        const root = mount('<p>[ab]</p>');

        expect(executeFormatCommand(root, 'unknown')).toBe(false);
        expect(root.innerHTML).toBe('<p>ab</p>');
    });
});

describe('changeCase', () => {
    it.each([
        ['lowercase', 'hello world-foo 1st'],
        ['uppercase', 'HELLO WORLD-FOO 1ST'],
        ['titlecase', 'Hello World-Foo 1st'],
    ])('%s changes only the selected text and keeps it selected', (mode, text) => {
        const root = mount('<p>xY [hELLo wORLD-foo 1st]</p>');

        expect(executeFormatCommand(root, 'changeCase', mode)).toBe(true);
        expect(root.innerHTML).toBe(`<p>xY ${text}</p>`);
        expect(selectedText()).toBe(text);
    });

    it('changes the case inside formatting and keeps the formatting', () => {
        const root = mount('<p>[he<b>ll</b>o] there</p>');

        expect(executeFormatCommand(root, 'changeCase', 'uppercase')).toBe(true);
        expect(root.innerHTML).toBe('<p>HE<b>LL</b>O there</p>');
        expect(selectedText()).toBe('HELLO');
    });

    it('title-cases letters outside the Latin alphabet', () => {
        const root = mount('<p>[élan ßtraße]</p>');

        executeFormatCommand(root, 'changeCase', 'titlecase');

        expect(root.innerHTML).toBe('<p>Élan SStraße</p>');
    });

    it.each([
        ['an unknown mode', '<p>[aB]</p>', 'sideways'],
        ['no mode', '<p>[aB]</p>', undefined],
        ['a collapsed selection', '<p>a|B</p>', 'uppercase'],
    ])('does nothing with %s', (_, html, mode) => {
        const root = mount(html);

        expect(executeFormatCommand(root, 'changeCase', mode)).toBe(false);
        expect(root.innerHTML).toBe('<p>aB</p>');
    });

    it('does nothing when the selection is outside the editor', () => {
        const root = mount('<p>aB</p>');
        const outside = mount('<p>[cD]</p>');

        expect(executeFormatCommand(root, 'changeCase', 'uppercase')).toBe(false);
        expect(outside.innerHTML).toBe('<p>cD</p>');
    });
});
