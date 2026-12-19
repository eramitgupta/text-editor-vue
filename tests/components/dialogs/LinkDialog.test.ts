import { describe, expect, it } from 'vitest';
import { nextTick } from 'vue';
import LinkDialog from '../../../src/components/dialogs/LinkDialog.vue';
import { mountComponent } from '../../helpers/component';

const initial = { url: '', text: '', title: '', target: '_self' as const };

function dialog(): HTMLElement {
    return document.body.querySelector('[role="dialog"]') as HTMLElement;
}

function button(label: string): HTMLButtonElement | undefined {
    return [...dialog().querySelectorAll('button')].find(
        (item) => item.textContent?.trim() === label,
    );
}

function inputs(): HTMLInputElement[] {
    return [...dialog().querySelectorAll('input')];
}

async function type(input: HTMLInputElement | HTMLSelectElement, value: string): Promise<void> {
    input.value = value;
    input.dispatchEvent(new Event(input instanceof HTMLSelectElement ? 'change' : 'input'));
    await nextTick();
}

async function open(props: Record<string, unknown> = {}) {
    return mountComponent(LinkDialog, {
        initial,
        allowRelative: false,
        canUnlink: false,
        ...props,
    });
}

describe('LinkDialog', () => {
    it('opens with the initial values', async () => {
        await open({
            initial: { url: 'https://a.test', text: 'A', title: 'T', target: '_blank' },
        });
        expect(dialog().getAttribute('aria-label')).toBe('Insert/edit link');
        expect(inputs().map((input) => input.value)).toEqual(['https://a.test', 'A', 'T']);
        expect(dialog().querySelector('select')?.value).toBe('_blank');
    });

    it('saves the edited link, trimming the URL', async () => {
        const { emitted } = await open();
        const [url, text, title] = inputs() as [
            HTMLInputElement,
            HTMLInputElement,
            HTMLInputElement,
        ];
        await type(url, '  https://example.com  ');
        await type(text, 'Example');
        await type(title, 'Go');
        await type(dialog().querySelector('select') as HTMLSelectElement, '_blank');
        button('Save')?.click();
        expect(emitted.save).toEqual([
            [{ url: 'https://example.com', text: 'Example', title: 'Go', target: '_blank' }],
        ]);
    });

    it('saves when the form is submitted', async () => {
        const { emitted } = await open();
        await type(inputs()[0] as HTMLInputElement, 'mailto:a@b.test');
        dialog()
            .querySelector('form')
            ?.dispatchEvent(new Event('submit', { cancelable: true }));
        expect(emitted.save?.[0]?.[0]).toMatchObject({ url: 'mailto:a@b.test' });
    });

    it.each(['javascript:alert(1)', 'java\tscript:alert(1)', 'data:text/html,<b>x</b>', ''])(
        'refuses the unsafe URL %j',
        async (url) => {
            const { emitted } = await open();
            await type(inputs()[0] as HTMLInputElement, url);
            button('Save')?.click();
            await nextTick();
            expect(emitted.save).toBeUndefined();
            expect(dialog().querySelector('[role="alert"]')?.textContent).toContain('safe');
        },
    );

    it('accepts relative URLs only when allowed', async () => {
        const refused = await open();
        await type(inputs()[0] as HTMLInputElement, '/docs/page');
        button('Save')?.click();
        expect(refused.emitted.save).toBeUndefined();
        refused.unmount();
        const allowed = await open({ allowRelative: true });
        await type(inputs()[0] as HTMLInputElement, '/docs/page');
        button('Save')?.click();
        expect(allowed.emitted.save?.[0]?.[0]).toMatchObject({ url: '/docs/page' });
    });

    it('shows Unlink only when the link can be removed', async () => {
        const without = await open();
        expect(button('Unlink')).toBeUndefined();
        without.unmount();
        const { emitted } = await open({ canUnlink: true });
        button('Unlink')?.click();
        expect(emitted.unlink).toHaveLength(1);
    });

    it('closes on Cancel and on Escape', async () => {
        const { emitted } = await open();
        button('Cancel')?.click();
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
        expect(emitted.close).toHaveLength(2);
        expect(emitted.save).toBeUndefined();
    });
});
