import { describe, expect, it } from 'vitest';
import MergeTagDropdown from '../../../src/components/merge-tags/MergeTagDropdown.vue';
import { mountComponent } from '../../helpers/component';

const items = [
    { value: 'first_name', name: 'First name', group: 'Person' },
    { value: 'company' },
    { value: 'last_name', group: 'Person' },
];

function base(props: Record<string, unknown> = {}): Record<string, unknown> {
    return { items, activeIndex: 0, query: 'na', positionStyle: { left: '4px' }, ...props };
}

function listbox(element: HTMLElement): HTMLElement {
    return element.querySelector('[role="listbox"]') as HTMLElement;
}

function options(element: HTMLElement): HTMLElement[] {
    return [...element.querySelectorAll<HTMLElement>('[role="option"]')];
}

describe('MergeTagDropdown', () => {
    it('groups the suggestions, keeping ungrouped ones apart', async () => {
        const { element } = await mountComponent(MergeTagDropdown, base());
        expect(listbox(element).getAttribute('aria-label')).toBe('Merge tag suggestions');
        expect(listbox(element).style.left).toBe('4px');
        const groups = [...element.querySelectorAll('[role="group"]')];
        expect(groups.map((group) => group.getAttribute('aria-label'))).toEqual([
            'Person',
            'Merge tags',
        ]);
        expect(
            groups[0]?.querySelector('.erag-merge-tag-dropdown__section-title')?.textContent,
        ).toBe('Person');
        expect(groups[1]?.querySelector('.erag-merge-tag-dropdown__section-title')).toBeNull();
    });

    it('shows each tag as {{value}} with its name', async () => {
        const { element } = await mountComponent(MergeTagDropdown, base());
        const values = [...element.querySelectorAll('.erag-merge-tag-dropdown__value')].map(
            (item) => item.textContent?.trim(),
        );
        expect(values).toEqual(['{{first_name}}', '{{last_name}}', '{{company}}']);
        expect(element.querySelector('.erag-merge-tag-dropdown__name')?.textContent?.trim()).toBe(
            'First name',
        );
    });

    it('announces the count for the query', async () => {
        const { element } = await mountComponent(MergeTagDropdown, base());
        expect(element.querySelector('.erag-merge-tag-dropdown__status')?.textContent?.trim()).toBe(
            '3 merge tag suggestions for na',
        );
    });

    it('marks the active option by its original index', async () => {
        const { element } = await mountComponent(MergeTagDropdown, base({ activeIndex: 2 }));
        const active = options(element).find(
            (item) => item.getAttribute('aria-selected') === 'true',
        );
        expect(active?.textContent).toContain('{{last_name}}');
        expect(active?.classList.contains('erag-is-active')).toBe(true);
        expect(listbox(element).getAttribute('aria-activedescendant')).toBe(active?.id);
    });

    it('emits activate and select for an option', async () => {
        const { element, emitted } = await mountComponent(MergeTagDropdown, base());
        const company = options(element)[2] as HTMLElement;
        company.dispatchEvent(new Event('pointerenter'));
        const down = new Event('pointerdown', { cancelable: true });
        company.dispatchEvent(down);
        expect(emitted.activate).toEqual([[1]]);
        expect(emitted.select).toEqual([[items[1]]]);
        expect(down.defaultPrevented).toBe(true);
    });

    it('shows an empty state without suggestions', async () => {
        const { element } = await mountComponent(MergeTagDropdown, base({ items: [] }));
        expect(element.querySelector('[role="status"]')?.textContent?.trim()).toBe(
            'No merge tags found',
        );
        expect(listbox(element).hasAttribute('aria-activedescendant')).toBe(false);
    });

    it('emits ready with its element once mounted', async () => {
        const { element, emitted } = await mountComponent(MergeTagDropdown, base());
        expect(emitted.ready?.[0]?.[0]).toBe(listbox(element));
    });
});
