import { describe, expect, it } from 'vitest';
import { h } from 'vue';
import MentionDropdown from '../../../src/components/mentions/MentionDropdown.vue';
import { mountComponent } from '../../helpers/component';

const items = [
    { id: 1, label: 'Ada Lovelace' },
    { id: 2, label: 'Grace Hopper' },
];

function base(props: Record<string, unknown> = {}): Record<string, unknown> {
    return {
        items,
        activeIndex: 0,
        state: 'results',
        query: 'a',
        positionStyle: { left: '5px', top: '6px' },
        ...props,
    };
}

function listbox(element: HTMLElement): HTMLElement {
    return element.querySelector('[role="listbox"]') as HTMLElement;
}

function options(element: HTMLElement): HTMLElement[] {
    return [...element.querySelectorAll<HTMLElement>('[role="option"]')];
}

function status(element: HTMLElement): string {
    return element.querySelector('.erag-mention-dropdown__status')?.textContent?.trim() ?? '';
}

describe('MentionDropdown', () => {
    it('lists the results with the active option referenced', async () => {
        const { element } = await mountComponent(MentionDropdown, base({ activeIndex: 1 }));
        expect(listbox(element).getAttribute('aria-label')).toBe('Mention suggestions');
        expect(listbox(element).style.left).toBe('5px');
        expect(options(element).map((option) => option.textContent?.trim())).toEqual([
            expect.stringContaining('Ada Lovelace'),
            expect.stringContaining('Grace Hopper'),
        ]);
        expect(options(element)[1]?.getAttribute('aria-selected')).toBe('true');
        expect(listbox(element).getAttribute('aria-activedescendant')).toBe(
            options(element)[1]?.id,
        );
        expect(status(element)).toBe('2 mention results available');
    });

    it('moves the active option when the index changes', async () => {
        const { element, setProps } = await mountComponent(MentionDropdown, base());
        await setProps({ activeIndex: 1 });
        expect(options(element)[0]?.getAttribute('aria-selected')).toBe('false');
        expect(listbox(element).getAttribute('aria-activedescendant')).toBe(
            options(element)[1]?.id,
        );
    });

    it('emits activate and select for an option', async () => {
        const { element, emitted } = await mountComponent(MentionDropdown, base());
        options(element)[1]?.dispatchEvent(new Event('pointerenter'));
        options(element)[1]?.dispatchEvent(new Event('pointerdown', { cancelable: true }));
        expect(emitted.activate).toEqual([[1]]);
        expect(emitted.select).toEqual([[items[1]]]);
    });

    it('shows the loading state', async () => {
        const { element } = await mountComponent(MentionDropdown, base({ state: 'loading' }));
        expect(listbox(element).classList.contains('erag-is-loading')).toBe(true);
        expect(element.querySelector('.erag-mention-dropdown__loading')?.textContent?.trim()).toBe(
            'Loading mentions…',
        );
        expect(status(element)).toBe('Loading mentions');
        expect(options(element)).toHaveLength(0);
        expect(listbox(element).hasAttribute('aria-activedescendant')).toBe(false);
    });

    it('shows the empty state', async () => {
        const { element } = await mountComponent(MentionDropdown, base({ state: 'empty' }));
        expect(listbox(element).classList.contains('erag-is-empty')).toBe(true);
        expect(element.querySelector('.erag-mention-dropdown__empty')?.textContent?.trim()).toBe(
            'No mentions found',
        );
        expect(status(element)).toBe('No mentions found');
    });

    it('shows the error state with a retry button', async () => {
        const { element, emitted } = await mountComponent(
            MentionDropdown,
            base({ state: 'error' }),
        );
        expect(listbox(element).classList.contains('erag-has-error')).toBe(true);
        expect(status(element)).toBe('Unable to load mentions');
        const retry = element.querySelector('.erag-mention-dropdown__retry') as HTMLButtonElement;
        retry.dispatchEvent(new Event('pointerdown', { cancelable: true }));
        expect(emitted.retry).toHaveLength(1);
    });

    it('renders the custom state slots with the query', async () => {
        const querySlot =
            (label: string) =>
            (...args: unknown[]) => {
                const [props] = args as [{ query: string }];
                return h('span', { class: 'custom' }, `${label}:${props.query}`);
            };
        const slots = {
            loading: querySlot('loading'),
            empty: querySlot('empty'),
            error: (...args: unknown[]) => {
                const [props] = args as [{ query: string; retry: () => void }];
                return h('button', { class: 'custom', onClick: props.retry }, props.query);
            },
        };
        const { element, setProps, emitted } = await mountComponent(
            MentionDropdown,
            base({ state: 'loading', query: 'gr' }),
            slots,
        );
        expect(element.querySelector('.custom')?.textContent).toBe('loading:gr');
        await setProps({ state: 'empty' });
        expect(element.querySelector('.custom')?.textContent).toBe('empty:gr');
        await setProps({ state: 'error' });
        (element.querySelector('.custom') as HTMLButtonElement).click();
        expect(emitted.retry).toHaveLength(1);
    });

    it('renders results through the item slot', async () => {
        const { element } = await mountComponent(MentionDropdown, base(), {
            item: (...args: unknown[]) => {
                const [props] = args as [{ item: { label: string }; active: boolean }];
                return h('b', `${props.item.label}${props.active ? '*' : ''}`);
            },
        });
        expect(options(element).map((option) => option.innerHTML)).toEqual([
            '<b>Ada Lovelace*</b>',
            '<b>Grace Hopper</b>',
        ]);
    });

    it('emits ready with its element once mounted', async () => {
        const { element, emitted } = await mountComponent(MentionDropdown, base());
        expect(emitted.ready?.[0]?.[0]).toBe(listbox(element));
    });
});
