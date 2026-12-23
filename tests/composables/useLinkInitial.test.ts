import { describe, expect, it } from 'vitest';
import { shallowRef } from 'vue';
import { useLinkInitial } from '../../src/composables/useLinkInitial';
import { mount } from '../helpers/editor';

function savedSelection(): Range | null {
    return document.getSelection()?.getRangeAt(0).cloneRange() ?? null;
}

describe('useLinkInitial', () => {
    it('fills the form from the link at the saved selection', () => {
        const root = mount(
            '<p><a href="https://example.test" title="Example" target="_blank">li|nk</a></p>',
        );
        const { initial, getSelectedAnchor } = useLinkInitial(
            shallowRef(root),
            shallowRef(savedSelection()),
        );

        expect(initial.value).toEqual({
            url: 'https://example.test',
            text: 'link',
            title: 'Example',
            target: '_blank',
        });
        expect(getSelectedAnchor()).toBe(root.querySelector('a'));
    });

    it('opens links in the same tab unless they target a new one', () => {
        const root = mount('<p><a href="/page" target="_parent">a|b</a></p>');
        const { initial } = useLinkInitial(shallowRef(root), shallowRef(savedSelection()));

        expect(initial.value.target).toBe('_self');
    });

    it('uses the selected text when no link is selected', () => {
        const root = mount('<p>say [hello] there</p>');
        const { initial, getSelectedAnchor } = useLinkInitial(
            shallowRef(root),
            shallowRef(savedSelection()),
        );

        expect(initial.value).toEqual({ url: '', text: 'hello', title: '', target: '_self' });
        expect(getSelectedAnchor()).toBeNull();
    });

    it('ignores a link outside the editor', () => {
        const outside = document.createElement('a');
        outside.href = 'https://outside.test';
        outside.textContent = 'outside';
        document.body.append(outside);
        const range = document.createRange();
        range.setStart(outside.firstChild as Text, 1);
        const root = mount('<p>inside</p>');

        const { initial } = useLinkInitial(shallowRef(root), shallowRef(range));

        expect(initial.value.url).toBe('');
        outside.remove();
    });

    it('returns empty values without an editor or a saved selection', () => {
        const { initial, getSelectedAnchor } = useLinkInitial(shallowRef(null), shallowRef(null));

        expect(initial.value).toEqual({ url: '', text: '', title: '', target: '_self' });
        expect(getSelectedAnchor()).toBeNull();
    });

    it('updates when the saved selection changes', () => {
        const root = mount('<p><a href="https://one.test">o|ne</a> two</p>');
        const first = savedSelection();
        const saved = shallowRef<Range | null>(first);
        const { initial } = useLinkInitial(shallowRef(root), saved);
        expect(initial.value.url).toBe('https://one.test');

        const second = document.createRange();
        const text = root.querySelector('p')?.lastChild as Text;
        second.setStart(text, 1);
        second.setEnd(text, 4);
        saved.value = second;

        expect(initial.value).toEqual({ url: '', text: 'two', title: '', target: '_self' });
    });
});
