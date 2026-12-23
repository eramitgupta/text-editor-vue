import { describe, expect, it } from 'vitest';
import { h, nextTick } from 'vue';
import MentionItem from '../../../src/components/mentions/MentionItem.vue';
import { mountComponent } from '../../helpers/component';

const ada = { id: 1, label: 'Ada Byron Lovelace', description: 'Mathematician' };

function option(element: HTMLElement): HTMLButtonElement {
    return element.querySelector('[role="option"]') as HTMLButtonElement;
}

describe('MentionItem', () => {
    it('renders an option with label, description and initials', async () => {
        const { element } = await mountComponent(MentionItem, {
            item: ada,
            active: false,
            optionId: 'opt-1',
        });
        expect(option(element).id).toBe('opt-1');
        expect(option(element).tabIndex).toBe(-1);
        expect(option(element).getAttribute('aria-selected')).toBe('false');
        expect(element.querySelector('.erag-mention-dropdown__label')?.textContent).toBe(
            'Ada Byron Lovelace',
        );
        expect(
            element.querySelector('.erag-mention-dropdown__description')?.textContent?.trim(),
        ).toBe('Mathematician');
        expect(
            element.querySelector('.erag-mention-dropdown__avatar-fallback')?.textContent?.trim(),
        ).toBe('AB');
    });

    it('omits the description when there is none', async () => {
        const { element } = await mountComponent(MentionItem, {
            item: { id: 2, label: 'grace' },
            active: false,
            optionId: 'opt-2',
        });
        expect(element.querySelector('.erag-mention-dropdown__description')).toBeNull();
        expect(
            element.querySelector('.erag-mention-dropdown__avatar-fallback')?.textContent?.trim(),
        ).toBe('G');
    });

    it('shows the avatar and falls back to initials when it fails to load', async () => {
        const { element } = await mountComponent(MentionItem, {
            item: { ...ada, avatar: 'https://cdn.test/ada.png' },
            active: false,
            optionId: 'opt-1',
        });
        const image = element.querySelector('img') as HTMLImageElement;
        expect(image.getAttribute('src')).toBe('https://cdn.test/ada.png');
        expect(image.alt).toBe('');
        image.dispatchEvent(new Event('error'));
        await nextTick();
        expect(element.querySelector('img')).toBeNull();
        expect(element.querySelector('.erag-mention-dropdown__avatar-fallback')).not.toBeNull();
    });

    it('shows a new avatar after a failed one', async () => {
        const { element, setProps } = await mountComponent(MentionItem, {
            item: { ...ada, avatar: 'https://cdn.test/broken.png' },
            active: false,
            optionId: 'opt-1',
        });
        element.querySelector('img')?.dispatchEvent(new Event('error'));
        await nextTick();
        await setProps({ item: { ...ada, avatar: 'https://cdn.test/fixed.png' } });
        expect(element.querySelector('img')?.getAttribute('src')).toBe(
            'https://cdn.test/fixed.png',
        );
    });

    it('marks the active option', async () => {
        const { element } = await mountComponent(MentionItem, {
            item: ada,
            active: true,
            optionId: 'opt-1',
        });
        expect(option(element).getAttribute('aria-selected')).toBe('true');
        expect(option(element).classList.contains('erag-is-active')).toBe(true);
    });

    it('activates on pointer enter and selects on pointer down', async () => {
        const { element, emitted } = await mountComponent(MentionItem, {
            item: ada,
            active: false,
            optionId: 'opt-1',
        });
        option(element).dispatchEvent(new Event('pointerenter'));
        const down = new Event('pointerdown', { cancelable: true });
        option(element).dispatchEvent(down);
        expect(emitted.activate).toHaveLength(1);
        expect(emitted.select).toHaveLength(1);
        expect(down.defaultPrevented).toBe(true);
    });

    it('renders custom content from the default slot', async () => {
        const { element } = await mountComponent(
            MentionItem,
            { item: ada, active: true, optionId: 'opt-1' },
            {
                default: (...args: unknown[]) => {
                    const [props] = args as [{ item: { label: string }; active: boolean }];
                    return h('em', `${props.item.label}:${props.active}`);
                },
            },
        );
        expect(option(element).innerHTML).toBe('<em>Ada Byron Lovelace:true</em>');
    });
});
