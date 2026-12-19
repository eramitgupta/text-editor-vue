import { describe, expect, it } from 'vitest';
import WordCountDialog from '../../../src/components/dialogs/WordCountDialog.vue';
import { mountComponent } from '../../helpers/component';

const counts = {
    document: { words: 12, charactersWithoutSpaces: 50, characters: 61 },
    selection: { words: 2, charactersWithoutSpaces: 8, characters: 9 },
};

function dialog(): HTMLElement {
    return document.body.querySelector('[role="dialog"]') as HTMLElement;
}

describe('WordCountDialog', () => {
    it('shows document and selection counts per row', async () => {
        await mountComponent(WordCountDialog, { counts });
        expect(dialog().getAttribute('aria-label')).toBe('Word Count');
        const rows = [...dialog().querySelectorAll('tbody tr')].map((row) =>
            [...row.children].map((cell) => cell.textContent?.trim()),
        );
        expect(rows).toEqual([
            ['Words', '12', '2'],
            ['Characters (no spaces)', '50', '8'],
            ['Characters', '61', '9'],
        ]);
    });

    it('closes from the Close button and on Escape', async () => {
        const { emitted } = await mountComponent(WordCountDialog, { counts });
        (dialog().querySelector('.erag-button--primary') as HTMLButtonElement).click();
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
        expect(emitted.close).toHaveLength(2);
    });
});
