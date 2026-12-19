import { describe, expect, it } from 'vitest';
import { nextTick } from 'vue';
import FindReplaceDialog from '../../../src/components/dialogs/FindReplaceDialog.vue';
import { mountComponent } from '../../helpers/component';
import { mount, selectedText } from '../../helpers/editor';

function dialog(): HTMLElement {
    return document.body.querySelector('[role="dialog"]') as HTMLElement;
}

function button(label: string): HTMLButtonElement {
    return [...dialog().querySelectorAll('button')].find(
        (item) => item.textContent?.trim() === label,
    ) as HTMLButtonElement;
}

function count(): string {
    return dialog().querySelector('.erag-find__count')?.textContent?.trim() ?? '';
}

async function fill(index: number, value: string): Promise<void> {
    const input = dialog().querySelectorAll<HTMLInputElement>('input:not([type])')[index];
    if (!input) throw new Error('missing input');
    input.value = value;
    input.dispatchEvent(new Event('input'));
    await nextTick();
}

async function check(index: number): Promise<void> {
    const box = dialog().querySelectorAll<HTMLInputElement>('input[type="checkbox"]')[index];
    if (!box) throw new Error('missing checkbox');
    box.checked = !box.checked;
    box.dispatchEvent(new Event('change'));
    await nextTick();
}

async function press(label: string): Promise<void> {
    button(label).click();
    await nextTick();
}

describe('FindReplaceDialog', () => {
    it('shows no matches until something is searched', async () => {
        const root = mount('<p>cat Cat cat</p>');
        await mountComponent(FindReplaceDialog, { root });
        expect(dialog().getAttribute('aria-label')).toBe('Find and replace');
        expect(count()).toBe('No matches');
    });

    it('counts case-insensitive matches and steps through them', async () => {
        const root = mount('<p>cat Cat cat</p>');
        await mountComponent(FindReplaceDialog, { root });
        await fill(0, 'cat');
        expect(count()).toBe('0 of 3');
        await press('Next');
        expect(count()).toBe('1 of 3');
        expect(selectedText()).toBe('cat');
        await press('Next');
        expect(selectedText()).toBe('Cat');
        await press('Previous');
        await press('Previous');
        expect(count()).toBe('3 of 3');
    });

    it('honours match case and whole word', async () => {
        const root = mount('<p>cat Cat category</p>');
        await mountComponent(FindReplaceDialog, { root });
        await fill(0, 'cat');
        expect(count()).toBe('0 of 3');
        await check(0);
        expect(count()).toBe('0 of 2');
        await check(1);
        expect(count()).toBe('0 of 1');
    });

    it('treats the search as plain text, not a pattern', async () => {
        const root = mount('<p>a.b axb</p>');
        await mountComponent(FindReplaceDialog, { root });
        await fill(0, 'a.b');
        expect(count()).toBe('0 of 1');
    });

    it('does not match across blocks', async () => {
        const root = mount('<p>foo</p><p>bar</p>');
        await mountComponent(FindReplaceDialog, { root });
        await fill(0, 'foobar');
        expect(count()).toBe('No matches');
    });

    it('replaces the current match and moves to the next', async () => {
        const root = mount('<p>one two one</p>');
        const { emitted } = await mountComponent(FindReplaceDialog, { root });
        await fill(0, 'one');
        await fill(1, '1');
        await press('Replace');
        expect(root.textContent).toBe('1 two one');
        expect(emitted.changed).toHaveLength(1);
        expect(count()).toBe('1 of 1');
        expect(selectedText()).toBe('one');
    });

    it('replaces the match chosen with Next, not the first one', async () => {
        const root = mount('<p>cat one cat two cat three</p>');
        await mountComponent(FindReplaceDialog, { root });
        await fill(0, 'cat');
        await fill(1, 'dog');
        await press('Next');
        await press('Next');
        expect(count()).toBe('2 of 3');
        await press('Replace');
        expect(root.textContent).toBe('cat one dog two cat three');
    });

    it('replaces a match selected by hand in the editor', async () => {
        const root = mount('<p>cat one [cat] two cat three</p>');
        await mountComponent(FindReplaceDialog, { root });
        await fill(0, 'cat');
        await fill(1, 'dog');
        await press('Replace');
        expect(root.textContent).toBe('cat one dog two cat three');
    });

    it('replaces every match', async () => {
        const root = mount('<p>one two one</p><p>one</p>');
        const { emitted } = await mountComponent(FindReplaceDialog, { root });
        await fill(0, 'one');
        await fill(1, 'three');
        await press('Replace all');
        expect(root.textContent).toBe('three two threethree');
        expect(root.querySelectorAll('p')).toHaveLength(2);
        expect(count()).toBe('No matches');
        expect(emitted.changed).toHaveLength(1);
    });

    it('deletes matches when the replacement is empty', async () => {
        const root = mount('<p>a-b-c</p>');
        await mountComponent(FindReplaceDialog, { root });
        await fill(0, '-');
        await press('Replace all');
        expect(root.textContent).toBe('abc');
    });

    it('does nothing without matches', async () => {
        const root = mount('<p>text</p>');
        const { emitted } = await mountComponent(FindReplaceDialog, { root });
        await fill(0, 'missing');
        await press('Next');
        await press('Replace');
        expect(root.textContent).toBe('text');
        expect(emitted.changed).toBeUndefined();
    });

    it('closes on Escape', async () => {
        const root = mount('<p>text</p>');
        const { emitted } = await mountComponent(FindReplaceDialog, { root });
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
        expect(emitted.close).toHaveLength(1);
    });
});
