import { describe, expect, it } from 'vitest';
import { computed } from 'vue';
import { useEditor } from '../../src/composables/useEditor';
import { normalizeEditorConfig } from '../../src/utils/config';
import type { EditorInit } from '../../src/types';
import { mount } from '../helpers/editor';

function createEditor(initialHtml: string, init: EditorInit = {}) {
    return useEditor(
        computed(() => normalizeEditorConfig(init)),
        initialHtml,
    );
}

describe('useEditor', () => {
    it('sanitizes the initial HTML', () => {
        const editor = createEditor('<p>Hi<script>alert(1)</script></p>');

        expect(editor.html.value).toBe('<p>Hi</p>');
    });

    it('keeps the initial HTML as given when sanitizing is off', () => {
        const editor = createEditor('<p>Hi<script>alert(1)</script></p>', { sanitize: false });

        expect(editor.html.value).toBe('<p>Hi<script>alert(1)</script></p>');
    });

    it('writes its HTML into the connected element and counts its text', () => {
        const editor = createEditor('<p>one two</p>');
        const root = mount('');

        editor.connect(root);

        expect(root.innerHTML).toBe('<p>one two</p>');
        expect(editor.counts.value).toEqual({ words: 2, characters: 7 });
    });

    it('reports an element without text or media as empty', () => {
        const connected = (html: string): boolean => {
            const editor = createEditor(html);
            editor.connect(mount(''));
            return editor.empty.value;
        };

        expect(connected('')).toBe(true);
        expect(connected('<p>   </p>')).toBe(true);
        expect(connected('<p>Text</p>')).toBe(false);
        expect(connected('<p><img src="https://example.test/a.png" alt=""></p>')).toBe(false);
        expect(connected('<hr>')).toBe(false);
    });

    it('updates emptiness as the content changes', () => {
        const editor = createEditor('<p>Text</p>');
        const root = mount('');
        editor.connect(root);
        expect(editor.empty.value).toBe(false);

        root.innerHTML = '<p><br></p>';
        editor.sync();
        expect(editor.empty.value).toBe(true);

        root.innerHTML = '<p>x</p>';
        editor.sync();
        expect(editor.empty.value).toBe(false);
    });

    it('turns Chrome font tags into spans when syncing', () => {
        const editor = createEditor('');
        const root = mount('');
        editor.connect(root);
        root.innerHTML = '<p><font color="#ff0000">red</font></p>';

        const html = editor.sync();

        expect(html).not.toContain('<font');
        expect(root.querySelector('span')?.style.color).not.toBe('');
        expect(root.textContent).toBe('red');
    });

    it('uses the stored HTML to decide emptiness before an element is connected', () => {
        expect(createEditor('<p>Text</p>').empty.value).toBe(false);
        expect(createEditor('   ').empty.value).toBe(true);
    });

    it('syncs the HTML from the element, leaving out transient content', () => {
        const editor = createEditor('<p>one</p>');
        const root = mount('');
        editor.connect(root);
        root.innerHTML = '<p>one two three</p><span data-erag-transient="true">ui</span>';

        expect(editor.sync()).toBe('<p>one two three</p>');
        expect(editor.html.value).toBe('<p>one two three</p>');
        expect(editor.counts.value.words).toBe(3);
    });

    it('returns the stored HTML from sync when no element is connected', () => {
        const editor = createEditor('<p>stored</p>');

        expect(editor.sync()).toBe('<p>stored</p>');
    });

    it('sanitizes HTML set later and writes it into the element', () => {
        const editor = createEditor('');
        const root = mount('');
        editor.connect(root);

        editor.setHtml('<p onclick="x()">Safe</p>');

        expect(editor.html.value).toBe('<p>Safe</p>');
        expect(root.innerHTML).toBe('<p>Safe</p>');
    });

    it('restores an earlier snapshot without cleaning it again', () => {
        const editor = createEditor('');
        const root = mount('');
        editor.connect(root);

        editor.restoreHtml('<p data-raw="1">one</p>');

        expect(editor.html.value).toBe('<p data-raw="1">one</p>');
        expect(root.innerHTML).toBe('<p data-raw="1">one</p>');
        expect(editor.counts.value.words).toBe(1);
    });

    it('returns the plain text without transient content', () => {
        const editor = createEditor('');
        expect(editor.getText()).toBe('');
        const root = mount('');
        editor.connect(root);
        root.innerHTML = '<p>Hello <span data-erag-transient="true">x</span>world</p>';

        expect(editor.getText()).toBe('Hello world');
    });

    it('recounts on request', () => {
        const editor = createEditor('<p>one</p>');
        const root = mount('');
        editor.connect(root);
        root.innerHTML = '<p>one two</p>';
        expect(editor.counts.value.words).toBe(1);

        editor.updateCounts();

        expect(editor.counts.value).toEqual({ words: 2, characters: 7 });
    });

    it('exposes clean for sanitizing other HTML', () => {
        const editor = createEditor('');

        expect(editor.clean('<a href="javascript:alert(1)">x</a>')).not.toContain('javascript');
    });
});
