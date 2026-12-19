import { describe, expect, it } from 'vitest';
import { nextTick } from 'vue';
import EmojiDialog from '../../../src/components/dialogs/EmojiDialog.vue';
import { EMOJIS } from '../../../src/constants/emojis';
import { mountComponent } from '../../helpers/component';

function dialog(): HTMLElement {
    return document.body.querySelector('[role="dialog"]') as HTMLElement;
}

function emojis(): HTMLButtonElement[] {
    return [...dialog().querySelectorAll<HTMLButtonElement>('[role="option"]')];
}

function category(name: string): HTMLButtonElement {
    return [...dialog().querySelectorAll<HTMLButtonElement>('.erag-emoji-dialog__category')].find(
        (item) => item.textContent?.trim() === name,
    ) as HTMLButtonElement;
}

async function search(value: string): Promise<void> {
    const input = dialog().querySelector('input[type="search"]') as HTMLInputElement;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    await nextTick();
}

describe('EmojiDialog', () => {
    it('lists every emoji under All by default', async () => {
        await mountComponent(EmojiDialog);
        expect(dialog().getAttribute('aria-label')).toBe('Emojis');
        expect(emojis()).toHaveLength(EMOJIS.length);
        expect(category('All').getAttribute('aria-pressed')).toBe('true');
    });

    it('filters by category', async () => {
        await mountComponent(EmojiDialog);
        category('Flags').click();
        await nextTick();
        const flags = EMOJIS.filter((emoji) => emoji.category === 'Flags');
        expect(emojis().map((button) => button.textContent?.trim())).toEqual(
            flags.map((emoji) => emoji.value),
        );
        expect(category('Flags').classList.contains('erag-is-active')).toBe(true);
        expect(category('All').getAttribute('aria-pressed')).toBe('false');
    });

    it('searches by label, ignoring case, and by the emoji itself', async () => {
        await mountComponent(EmojiDialog);
        await search('THUMBS UP');
        expect(emojis().map((button) => button.getAttribute('aria-label'))).toContain('Thumbs up');
        expect(emojis().every((button) => /thumbs up/i.test(button.title))).toBe(true);
        await search('😀');
        expect(emojis().map((button) => button.textContent?.trim())).toEqual(['😀']);
    });

    it('shows an empty state when nothing matches', async () => {
        await mountComponent(EmojiDialog);
        await search('no-such-emoji');
        expect(emojis()).toHaveLength(0);
        expect(dialog().querySelector('[role="status"]')?.textContent?.trim()).toBe(
            'No emojis found',
        );
    });

    it('emits the chosen emoji', async () => {
        const { emitted } = await mountComponent(EmojiDialog);
        emojis()[0]?.click();
        expect(emitted.select).toEqual([[EMOJIS[0]?.value]]);
    });

    it('closes from the Close button and on Escape', async () => {
        const { emitted } = await mountComponent(EmojiDialog);
        (dialog().querySelector('.erag-button--primary') as HTMLButtonElement).click();
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
        expect(emitted.close).toHaveLength(2);
    });
});
