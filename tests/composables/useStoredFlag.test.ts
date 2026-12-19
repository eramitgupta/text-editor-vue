import { afterEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, h } from 'vue';
import { useStoredFlag } from '../../src/composables/useStoredFlag';
import { mountComponent } from '../helpers/component';

const KEY = 'test:flag';

type StoredFlag = ReturnType<typeof useStoredFlag>;

async function mountFlag(initial?: boolean): Promise<StoredFlag> {
    let flag: StoredFlag | undefined;
    await mountComponent(
        defineComponent({
            setup() {
                flag = useStoredFlag(KEY, initial);
                return () => h('div');
            },
        }),
    );
    return flag as StoredFlag;
}

afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
});

describe('useStoredFlag', () => {
    it('starts from the default when nothing is stored', async () => {
        expect((await mountFlag()).enabled.value).toBe(false);
        expect((await mountFlag(true)).enabled.value).toBe(true);
    });

    it('saves every toggle and reads it back on the next mount', async () => {
        const flag = await mountFlag();
        flag.toggle();
        expect(flag.enabled.value).toBe(true);
        expect(localStorage.getItem(KEY)).toBe('true');
        expect((await mountFlag()).enabled.value).toBe(true);

        flag.toggle();
        expect(localStorage.getItem(KEY)).toBe('false');
        expect((await mountFlag(true)).enabled.value).toBe(false);
    });

    it('does not write to storage just by reading it on mount', async () => {
        const setItem = vi.spyOn(Storage.prototype, 'setItem');
        localStorage.setItem(KEY, 'true');
        setItem.mockClear();
        expect((await mountFlag()).enabled.value).toBe(true);
        expect(setItem).not.toHaveBeenCalled();
    });

    it('keeps working in memory when storage is blocked', async () => {
        vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
            throw new Error('blocked');
        });
        vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
            throw new Error('blocked');
        });
        const flag = await mountFlag();
        flag.toggle();
        expect(flag.enabled.value).toBe(true);
    });
});
