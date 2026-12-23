import { describe, expect, it, vi } from 'vitest';
import { computed, defineComponent, h, nextTick, shallowRef } from 'vue';
import { useMergeTagSidebar } from '../../src/composables/useMergeTagSidebar';
import { normalizeMergeTagConfig } from '../../src/config/mergeTagConfig';
import type { MergeTagConfig, MergeTagItem } from '../../src/types';
import { mountComponent } from '../helpers/component';

type Sidebar = ReturnType<typeof useMergeTagSidebar>;

async function setup() {
    const options = shallowRef<MergeTagConfig>({ items: [{ value: 'first_name' }] });
    const disabled = shallowRef(false);
    const locked = shallowRef(false);
    const calls: string[] = [];
    const callbacks = {
        saveSelection: vi.fn(() => {
            calls.push('save');
        }),
        restoreSelection: vi.fn(() => {
            calls.push('restore');
            return true;
        }),
        insert: vi.fn((item: MergeTagItem) => {
            calls.push(`insert ${item.value}`);
        }),
    };
    const sources = {
        config: computed(() => normalizeMergeTagConfig(options.value)),
        disabled: computed(() => disabled.value),
        locked: computed(() => locked.value),
    };
    let api: Sidebar | undefined;
    let other: Sidebar | undefined;
    await mountComponent(
        defineComponent({
            setup() {
                api = useMergeTagSidebar(sources, callbacks);
                other = useMergeTagSidebar(sources, callbacks);
                return () => h('div');
            },
        }),
    );
    return {
        sidebar: api as Sidebar,
        other: other as Sidebar,
        options,
        disabled,
        locked,
        callbacks,
        calls,
    };
}

describe('useMergeTagSidebar', () => {
    it('has an element id without colons, unique for each sidebar', async () => {
        const { sidebar, other } = await setup();

        expect(sidebar.id).toMatch(/^erag-merge-tag-sidebar-[^:]+$/);
        expect(sidebar.id).not.toBe(other.id);
    });

    it('opens and closes on toggle', async () => {
        const { sidebar } = await setup();
        expect(sidebar.isOpen.value).toBe(false);

        sidebar.toggle();
        expect(sidebar.isOpen.value).toBe(true);

        sidebar.toggle();
        expect(sidebar.isOpen.value).toBe(false);
    });

    it('does not open while disabled', async () => {
        const { sidebar, disabled } = await setup();
        disabled.value = true;

        sidebar.toggle();

        expect(sidebar.isOpen.value).toBe(false);
    });

    it('closes on request', async () => {
        const { sidebar } = await setup();
        sidebar.toggle();

        sidebar.close();

        expect(sidebar.isOpen.value).toBe(false);
    });

    it('saves the selection when a menu opens and closes for any other menu', async () => {
        const { sidebar, callbacks } = await setup();
        sidebar.toggle();

        sidebar.handleMenubarOpening('merge-tags');
        expect(sidebar.isOpen.value).toBe(true);

        sidebar.handleMenubarOpening('insert');
        expect(sidebar.isOpen.value).toBe(false);
        expect(callbacks.saveSelection).toHaveBeenCalledTimes(2);
    });

    it('inserts a tag at the restored selection and saves the new one', async () => {
        const { sidebar, calls } = await setup();

        sidebar.select({ value: '{{first_name}}' });

        expect(calls).toEqual(['restore', 'insert {{first_name}}', 'save']);
    });

    it('does not insert while locked', async () => {
        const { sidebar, locked, callbacks } = await setup();
        locked.value = true;

        sidebar.select({ value: '{{first_name}}' });

        expect(callbacks.insert).not.toHaveBeenCalled();
    });

    it('closes when merge tags are turned off', async () => {
        const { sidebar, options } = await setup();
        sidebar.toggle();

        options.value = { enabled: false, items: [{ value: 'first_name' }] };
        await nextTick();

        expect(sidebar.isOpen.value).toBe(false);
    });

    it('closes when no merge tags are left', async () => {
        const { sidebar, options } = await setup();
        sidebar.toggle();

        options.value = { items: [] };
        await nextTick();

        expect(sidebar.isOpen.value).toBe(false);
    });

    it('stays open when the tags change but some remain', async () => {
        const { sidebar, options } = await setup();
        sidebar.toggle();

        options.value = { items: [{ value: 'last_name' }] };
        await nextTick();

        expect(sidebar.isOpen.value).toBe(true);
    });
});
