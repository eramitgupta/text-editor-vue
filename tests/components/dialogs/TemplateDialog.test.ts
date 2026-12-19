import { describe, expect, it } from 'vitest';
import { nextTick } from 'vue';
import TemplateDialog from '../../../src/components/dialogs/TemplateDialog.vue';
import { normalizeEditorConfig } from '../../../src/utils/config';
import { mountComponent } from '../../helpers/component';

const items = [
    { id: 1, label: 'Welcome', content: '<p>Hello <b>there</b></p>', group: 'Email' },
    {
        id: 2,
        label: 'Invoice',
        content: '<p onclick="steal()">Pay</p><script>bad()</script>',
        description: 'Billing note',
    },
];

function dialog(): HTMLElement {
    return document.body.querySelector('[role="dialog"]') as HTMLElement;
}

function templateButtons(): HTMLButtonElement[] {
    return [...dialog().querySelectorAll<HTMLButtonElement>('.erag-template-dialog__item')];
}

function insertButton(): HTMLButtonElement {
    return [...dialog().querySelectorAll('button')].find(
        (item) => item.textContent?.trim() === 'Insert',
    ) as HTMLButtonElement;
}

function preview(): HTMLElement | null {
    return dialog().querySelector('.erag-template-dialog__preview-content');
}

async function search(value: string): Promise<void> {
    const input = dialog().querySelector('input[type="search"]') as HTMLInputElement;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    await nextTick();
}

async function open(list = items) {
    return mountComponent(TemplateDialog, {
        templates: { enabled: true, items: list },
        config: normalizeEditorConfig(),
    });
}

describe('TemplateDialog', () => {
    it('groups templates, defaulting to General', async () => {
        await open();
        const groups = [...dialog().querySelectorAll('.erag-template-dialog__group-title')];
        expect(groups.map((item) => item.textContent)).toEqual(['Email', 'General']);
        expect(dialog().querySelector('.erag-template-dialog__item-description')?.textContent).toBe(
            'Billing note',
        );
    });

    it('selects and previews the first template', async () => {
        await open();
        expect(templateButtons()[0]?.getAttribute('aria-pressed')).toBe('true');
        expect(preview()?.innerHTML).toBe('<p>Hello <b>there</b></p>');
    });

    it('previews the clicked template, sanitized', async () => {
        await open();
        templateButtons()[1]?.click();
        await nextTick();
        expect(templateButtons()[1]?.classList.contains('erag-is-active')).toBe(true);
        expect(preview()?.textContent).toBe('Pay');
        expect(preview()?.innerHTML).not.toContain('onclick');
        expect(preview()?.innerHTML).not.toContain('script');
    });

    it('inserts the selected template', async () => {
        const { emitted } = await open();
        templateButtons()[1]?.click();
        await nextTick();
        insertButton().click();
        expect(emitted.insert).toEqual([[items[1]]]);
    });

    it('inserts a template on double click', async () => {
        const { emitted } = await open();
        templateButtons()[1]?.dispatchEvent(new MouseEvent('dblclick'));
        expect(emitted.insert).toEqual([[items[1]]]);
    });

    it('searches label, description and group, and reselects the first match', async () => {
        await open();
        await search('billing');
        expect(templateButtons().map((item) => item.textContent?.trim())).toEqual([
            'InvoiceBilling note',
        ]);
        expect(templateButtons()[0]?.getAttribute('aria-pressed')).toBe('true');
        await search('EMAIL');
        expect(templateButtons()).toHaveLength(1);
        expect(preview()?.textContent).toBe('Hello there');
    });

    it('shows empty states and disables Insert with nothing to insert', async () => {
        const { emitted } = await open();
        await search('nothing at all');
        expect(dialog().textContent).toContain('No templates found');
        expect(dialog().textContent).toContain('Select a template to preview it');
        expect(insertButton().disabled).toBe(true);
        insertButton().click();
        expect(emitted.insert).toBeUndefined();
    });

    it('cancels without inserting, also on Escape', async () => {
        const { emitted } = await open();
        [...dialog().querySelectorAll('button')]
            .find((item) => item.textContent?.trim() === 'Cancel')
            ?.click();
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
        expect(emitted.close).toHaveLength(2);
        expect(emitted.insert).toBeUndefined();
    });
});
