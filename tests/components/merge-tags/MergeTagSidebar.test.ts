import { describe, expect, it } from 'vitest';
import MergeTagSidebar from '../../../src/components/merge-tags/MergeTagSidebar.vue';
import { mountComponent } from '../../helpers/component';

const items = [
    { value: 'first_name', name: 'First name', group: 'Person' },
    { value: 'company' },
    { value: 'last_name', group: 'Person' },
];

function values(element: HTMLElement): HTMLButtonElement[] {
    return [...element.querySelectorAll<HTMLButtonElement>('.erag-merge-tag-sidebar__item-value')];
}

describe('MergeTagSidebar', () => {
    it('renders a labelled panel with the given id', async () => {
        const { element } = await mountComponent(MergeTagSidebar, {
            id: 'tags-1',
            items,
            disabled: false,
        });
        const aside = element.querySelector('aside') as HTMLElement;
        expect(aside.id).toBe('tags-1');
        expect(aside.getAttribute('aria-label')).toBe('Merge tags');
    });

    it('groups the tags and shows names and values', async () => {
        const { element } = await mountComponent(MergeTagSidebar, {
            id: 'tags',
            items,
            disabled: false,
        });
        const titles = [...element.querySelectorAll('.erag-merge-tag-sidebar__group-title')];
        expect(titles.map((title) => title.textContent?.trim())).toEqual(['Person']);
        expect(values(element).map((button) => button.textContent?.trim())).toEqual([
            '{{first_name}}',
            '{{last_name}}',
            '{{company}}',
        ]);
        expect(
            element.querySelector('.erag-merge-tag-sidebar__item-name')?.textContent?.trim(),
        ).toBe('First name');
    });

    it('emits the clicked tag', async () => {
        const { element, emitted } = await mountComponent(MergeTagSidebar, {
            id: 'tags',
            items,
            disabled: false,
        });
        values(element)[2]?.click();
        expect(emitted.select).toEqual([[items[1]]]);
    });

    it('keeps the editor selection on mousedown', async () => {
        const { element } = await mountComponent(MergeTagSidebar, {
            id: 'tags',
            items,
            disabled: false,
        });
        const event = new MouseEvent('mousedown', { cancelable: true });
        values(element)[0]?.dispatchEvent(event);
        expect(event.defaultPrevented).toBe(true);
    });

    it('disables the tags when disabled', async () => {
        const { element, emitted } = await mountComponent(MergeTagSidebar, {
            id: 'tags',
            items,
            disabled: true,
        });
        expect(values(element).every((button) => button.disabled)).toBe(true);
        values(element)[0]?.click();
        expect(emitted.select).toBeUndefined();
    });

    it('shows an empty state without tags', async () => {
        const { element } = await mountComponent(MergeTagSidebar, {
            id: 'tags',
            items: [],
            disabled: false,
        });
        expect(element.querySelector('.erag-merge-tag-sidebar__empty')?.textContent?.trim()).toBe(
            'No merge tags configured',
        );
    });

    it('closes from the close button and on Escape', async () => {
        const { element, emitted } = await mountComponent(MergeTagSidebar, {
            id: 'tags',
            items,
            disabled: false,
        });
        const close = element.querySelector('.erag-merge-tag-sidebar__close') as HTMLButtonElement;
        expect(close.getAttribute('aria-label')).toBe('Close merge tags');
        close.click();
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
        expect(emitted.close).toHaveLength(2);
    });

    it('stops listening for Escape once unmounted', async () => {
        const { emitted, unmount } = await mountComponent(MergeTagSidebar, {
            id: 'tags',
            items,
            disabled: false,
        });
        unmount();
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
        expect(emitted.close).toBeUndefined();
    });
});
