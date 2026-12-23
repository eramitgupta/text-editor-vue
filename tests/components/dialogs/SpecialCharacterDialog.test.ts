import { describe, expect, it } from 'vitest';
import { nextTick } from 'vue';
import SpecialCharacterDialog from '../../../src/components/dialogs/SpecialCharacterDialog.vue';
import {
    ALL_SPECIAL_CHARACTERS,
    SPECIAL_CHARACTER_CATEGORIES,
} from '../../../src/constants/specialCharacters';
import { mountComponent } from '../../helpers/component';

function dialog(): HTMLElement {
    return document.body.querySelector('[role="dialog"]') as HTMLElement;
}

function symbols(): HTMLButtonElement[] {
    return [...dialog().querySelectorAll<HTMLButtonElement>('.erag-character-dialog__symbol')];
}

function tab(name: string): HTMLButtonElement {
    return [...dialog().querySelectorAll<HTMLButtonElement>('[role="tab"]')].find(
        (item) => item.textContent?.trim() === name,
    ) as HTMLButtonElement;
}

async function search(value: string): Promise<void> {
    const input = dialog().querySelector('input[type="search"]') as HTMLInputElement;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    await nextTick();
}

describe('SpecialCharacterDialog', () => {
    it('shows All plus every category, with all characters listed', async () => {
        await mountComponent(SpecialCharacterDialog);
        expect(dialog().getAttribute('aria-label')).toBe('Special Character');
        const tabs = [...dialog().querySelectorAll('[role="tab"]')].map((item) =>
            item.textContent?.trim(),
        );
        expect(tabs).toEqual(['All', ...SPECIAL_CHARACTER_CATEGORIES.map((item) => item.name)]);
        expect(tab('All').getAttribute('aria-selected')).toBe('true');
        expect(symbols()).toHaveLength(ALL_SPECIAL_CHARACTERS.length);
    });

    it('filters by category', async () => {
        await mountComponent(SpecialCharacterDialog);
        tab('Arrows').click();
        await nextTick();
        const arrows = SPECIAL_CHARACTER_CATEGORIES.find((item) => item.name === 'Arrows');
        expect(symbols().map((item) => item.textContent?.trim())).toEqual(
            arrows?.items.map((item) => item.value),
        );
        expect(tab('Arrows').classList.contains('erag-is-active')).toBe(true);
    });

    it('searches by name, character and group', async () => {
        await mountComponent(SpecialCharacterDialog);
        await search('Leftwards arrow');
        expect(symbols().map((item) => item.textContent?.trim())).toContain('←');
        await search('→');
        expect(symbols().map((item) => item.textContent?.trim())).toEqual(['→']);
        await search('arrow');
        expect(symbols().length).toBeGreaterThan(10);
    });

    it('shows an empty state when nothing matches', async () => {
        await mountComponent(SpecialCharacterDialog);
        await search('zzzz-nothing');
        expect(symbols()).toHaveLength(0);
        expect(dialog().querySelector('.erag-character-dialog__empty')?.textContent?.trim()).toBe(
            'No characters found',
        );
    });

    it('emits the chosen character', async () => {
        const { emitted } = await mountComponent(SpecialCharacterDialog);
        const first = ALL_SPECIAL_CHARACTERS[0];
        expect(symbols()[0]?.getAttribute('aria-label')).toBe(
            `Insert ${first?.label}: ${first?.value}`,
        );
        symbols()[0]?.click();
        expect(emitted.select).toEqual([[first?.value]]);
    });

    it('closes from the Close button and on Escape', async () => {
        const { emitted } = await mountComponent(SpecialCharacterDialog);
        (dialog().querySelector('.erag-button--primary') as HTMLButtonElement).click();
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
        expect(emitted.close).toHaveLength(2);
    });
});
