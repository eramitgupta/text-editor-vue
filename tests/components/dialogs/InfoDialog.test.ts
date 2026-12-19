import { describe, expect, it } from 'vitest';
import InfoDialog from '../../../src/components/dialogs/InfoDialog.vue';
import { EDITOR_VERSION } from '../../../src/constants/packageInfo';
import { mountComponent } from '../../helpers/component';

function dialog(): HTMLElement {
    return document.body.querySelector('[role="dialog"]') as HTMLElement;
}

describe('InfoDialog', () => {
    it('shows the about page with version and safe external links', async () => {
        await mountComponent(InfoDialog, { kind: 'about' });
        expect(dialog().getAttribute('aria-label')).toBe('About');
        expect(dialog().querySelector('.erag-info__version')?.textContent).toBe(
            `v${EDITOR_VERSION}`,
        );
        const links = [...dialog().querySelectorAll('a')];
        expect(links.map((link) => link.getAttribute('href'))).toEqual([
            'https://github.com/eramitgupta/text-editor-vue',
            'https://erag.in/text-editor-vue',
        ]);
        expect(links.every((link) => link.rel === 'noopener noreferrer')).toBe(true);
        expect(links.every((link) => link.target === '_blank')).toBe(true);
        expect(dialog().querySelector('.erag-shortcuts')).toBeNull();
    });

    it('lists the keyboard shortcuts', async () => {
        await mountComponent(InfoDialog, { kind: 'shortcuts' });
        expect(dialog().getAttribute('aria-label')).toBe('Shortcuts');
        const terms = [...dialog().querySelectorAll('dt')].map((term) => term.textContent);
        expect(terms).toEqual([
            'Bold',
            'Italic',
            'Underline',
            'Undo',
            'Redo',
            'Link',
            'Find',
            'Help',
        ]);
        expect(dialog().querySelector('dd')?.textContent).toBe('Ctrl/⌘ B');
        expect(dialog().querySelector('.erag-info')).toBeNull();
    });

    it('closes from the Close button and on Escape', async () => {
        const { emitted } = await mountComponent(InfoDialog, { kind: 'about' });
        (dialog().querySelector('.erag-button--primary') as HTMLButtonElement).click();
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
        expect(emitted.close).toHaveLength(2);
    });
});
