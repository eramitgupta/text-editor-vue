import { describe, expect, it } from 'vitest';
import { shallowRef } from 'vue';
import { useWordCount } from '../../src/composables/useWordCount';
import { mount } from '../helpers/editor';

describe('useWordCount', () => {
    it('counts the words and characters of the whole document', () => {
        const root = mount('<p>one two</p><p>three</p>');
        const counts = useWordCount(shallowRef(root), shallowRef(null));

        expect(counts.value.document).toEqual({
            words: 3,
            characters: 13,
            charactersWithoutSpaces: 11,
        });
    });

    it('counts the selected text separately from the document', () => {
        const root = mount('<p>one [two thr]ee</p>');
        const range = document.getSelection()?.getRangeAt(0) ?? null;
        const counts = useWordCount(shallowRef(root), shallowRef(range));

        expect(counts.value.selection).toEqual({
            words: 2,
            characters: 7,
            charactersWithoutSpaces: 6,
        });
    });

    it('treats non-breaking spaces as word separators', () => {
        const root = mount('<p>one two</p>');
        const counts = useWordCount(shallowRef(root), shallowRef(null));

        expect(counts.value.document.words).toBe(2);
        expect(counts.value.document.charactersWithoutSpaces).toBe(6);
    });

    it('reports zero for a missing editor and an empty selection', () => {
        const counts = useWordCount(shallowRef(null), shallowRef(null));

        expect(counts.value).toEqual({
            document: { words: 0, characters: 0, charactersWithoutSpaces: 0 },
            selection: { words: 0, characters: 0, charactersWithoutSpaces: 0 },
        });
    });

    it('updates when the selected range changes', () => {
        const root = mount('<p>[alpha] beta gamma</p>');
        const selected = shallowRef<Range | null>(null);
        const counts = useWordCount(shallowRef(root), selected);
        expect(counts.value.selection.words).toBe(0);

        selected.value = document.getSelection()?.getRangeAt(0) ?? null;

        expect(counts.value.selection.words).toBe(1);
        expect(counts.value.selection.characters).toBe(5);
    });
});
