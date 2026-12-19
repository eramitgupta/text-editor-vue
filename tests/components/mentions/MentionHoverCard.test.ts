import { describe, expect, it } from 'vitest';
import { nextTick } from 'vue';
import MentionHoverCard from '../../../src/components/mentions/MentionHoverCard.vue';
import { mountComponent } from '../../helpers/component';

const ada = {
    id: 1,
    label: 'Ada Lovelace',
    description: 'Mathematician',
    value: 'ada@example.test',
};

function card(element: HTMLElement): HTMLElement {
    return element.querySelector('[role="tooltip"]') as HTMLElement;
}

describe('MentionHoverCard', () => {
    it('shows the label, description and value at the given position', async () => {
        const { element } = await mountComponent(MentionHoverCard, {
            item: ada,
            positionStyle: { left: '10px', top: '20px' },
        });
        expect(card(element).style.left).toBe('10px');
        expect(card(element).style.top).toBe('20px');
        expect(element.querySelector('.erag-mention-hover-card__label')?.textContent).toBe(
            'Ada Lovelace',
        );
        expect(
            element.querySelector('.erag-mention-hover-card__description')?.textContent?.trim(),
        ).toBe('Mathematician');
        expect(element.querySelector('.erag-mention-hover-card__value')?.textContent?.trim()).toBe(
            'ada@example.test',
        );
    });

    it('leaves out missing description and value, showing initials', async () => {
        const { element } = await mountComponent(MentionHoverCard, {
            item: { id: 2, label: 'grace hopper' },
            positionStyle: {},
        });
        expect(element.querySelector('.erag-mention-hover-card__description')).toBeNull();
        expect(element.querySelector('.erag-mention-hover-card__value')).toBeNull();
        expect(
            element.querySelector('.erag-mention-hover-card__avatar-fallback')?.textContent?.trim(),
        ).toBe('GH');
    });

    it('shows the avatar and falls back to initials on error', async () => {
        const { element } = await mountComponent(MentionHoverCard, {
            item: { ...ada, avatar: 'https://cdn.test/ada.png' },
            positionStyle: {},
        });
        const image = element.querySelector('img') as HTMLImageElement;
        expect(image.getAttribute('src')).toBe('https://cdn.test/ada.png');
        image.dispatchEvent(new Event('error'));
        await nextTick();
        expect(element.querySelector('img')).toBeNull();
        expect(
            element.querySelector('.erag-mention-hover-card__avatar-fallback')?.textContent?.trim(),
        ).toBe('AL');
    });

    it('shows a new avatar after a failed one', async () => {
        const { element, setProps } = await mountComponent(MentionHoverCard, {
            item: { ...ada, avatar: 'https://cdn.test/broken.png' },
            positionStyle: {},
        });
        element.querySelector('img')?.dispatchEvent(new Event('error'));
        await nextTick();
        await setProps({ item: { ...ada, avatar: 'https://cdn.test/fixed.png' } });
        expect(element.querySelector('img')?.getAttribute('src')).toBe(
            'https://cdn.test/fixed.png',
        );
    });

    it('emits ready with its element once mounted', async () => {
        const { element, emitted } = await mountComponent(MentionHoverCard, {
            item: ada,
            positionStyle: {},
        });
        expect(emitted.ready?.[0]?.[0]).toBe(card(element));
    });
});
