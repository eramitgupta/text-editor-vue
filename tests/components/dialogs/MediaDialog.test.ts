import { describe, expect, it } from 'vitest';
import { nextTick } from 'vue';
import MediaDialog from '../../../src/components/dialogs/MediaDialog.vue';
import { mountComponent } from '../../helpers/component';

function dialog(): HTMLElement {
    return document.body.querySelector('[role="dialog"]') as HTMLElement;
}

function button(label: string): HTMLButtonElement | undefined {
    return [...dialog().querySelectorAll('button')].find(
        (item) => item.textContent?.trim() === label,
    );
}

function field(label: string): HTMLInputElement | HTMLSelectElement {
    const wrapper = [...dialog().querySelectorAll('label')].find(
        (item) => item.querySelector('.erag-field__label')?.textContent === label,
    );
    return wrapper?.querySelector('input, select') as HTMLInputElement | HTMLSelectElement;
}

async function change(label: string, value: string): Promise<void> {
    const element = field(label);
    element.value = value;
    element.dispatchEvent(new Event(element instanceof HTMLSelectElement ? 'change' : 'input'));
    await nextTick();
}

describe('MediaDialog', () => {
    it('opens as a video with default size and poster fields', async () => {
        await mountComponent(MediaDialog, { allowRelative: false });
        expect(dialog().getAttribute('aria-label')).toBe('Insert media');
        expect(field('Media type').value).toBe('video');
        expect(field('Width').value).toBe('640');
        expect(field('Height').value).toBe('360');
        expect(field('Poster image')).toBeDefined();
    });

    it('hides size fields for audio and poster for embeds', async () => {
        await mountComponent(MediaDialog, { allowRelative: false });
        await change('Media type', 'audio');
        expect(field('Width')).toBeUndefined();
        expect(field('Poster image')).toBeUndefined();
        await change('Media type', 'iframe');
        expect(field('Width')).toBeDefined();
        expect(field('Poster image')).toBeUndefined();
    });

    it('saves a safe video', async () => {
        const { emitted } = await mountComponent(MediaDialog, { allowRelative: false });
        await change('Source URL', ' https://cdn.test/movie.mp4 ');
        await change('Width', '320');
        await change('Poster image', 'https://cdn.test/poster.png');
        button('Save')?.click();
        const saved = emitted.save?.[0]?.[0] as Record<string, unknown>;
        expect(saved).toMatchObject({
            type: 'video',
            src: 'https://cdn.test/movie.mp4',
            height: '360',
            poster: 'https://cdn.test/poster.png',
        });
        expect(String(saved.width)).toBe('320');
    });

    it('refuses unsafe sources', async () => {
        const { emitted } = await mountComponent(MediaDialog, { allowRelative: false });
        await change('Source URL', 'javascript:alert(1)');
        button('Save')?.click();
        await nextTick();
        expect(emitted.save).toBeUndefined();
        expect(dialog().querySelector('.erag-field__error')?.textContent).toContain('safe');
    });

    it('requires HTTPS for embeds', async () => {
        const { emitted } = await mountComponent(MediaDialog, { allowRelative: false });
        await change('Media type', 'iframe');
        await change('Source URL', 'http://video.test/embed');
        button('Save')?.click();
        expect(emitted.save).toBeUndefined();
        await change('Source URL', 'https://video.test/embed');
        button('Save')?.click();
        expect(emitted.save?.[0]?.[0]).toMatchObject({ type: 'iframe' });
    });

    it('accepts relative sources only when allowed', async () => {
        const refused = await mountComponent(MediaDialog, { allowRelative: false });
        await change('Source URL', 'media/a.mp4');
        button('Save')?.click();
        expect(refused.emitted.save).toBeUndefined();
        refused.unmount();
        const allowed = await mountComponent(MediaDialog, { allowRelative: true });
        await change('Source URL', 'media/a.mp4');
        button('Save')?.click();
        expect(allowed.emitted.save?.[0]?.[0]).toMatchObject({ src: 'media/a.mp4' });
    });

    it('cancels without saving, also on Escape', async () => {
        const { emitted } = await mountComponent(MediaDialog, { allowRelative: false });
        button('Cancel')?.click();
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
        expect(emitted.close).toHaveLength(2);
        expect(emitted.save).toBeUndefined();
    });
});
