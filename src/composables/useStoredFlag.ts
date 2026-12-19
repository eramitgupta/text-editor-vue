import { onMounted, readonly, shallowRef } from 'vue';

/**
 * A yes/no setting kept in localStorage, so it survives a page reload.
 * The stored value is read after mount, so server rendering and hydration see the default.
 * It changes only through `toggle`, which saves the new value at once.
 * When storage is blocked or full, the value lives in memory only.
 */
export function useStoredFlag(key: string, initial = false) {
    const flag = shallowRef(initial);

    onMounted(() => {
        const stored = readFlag(key);
        if (stored !== null) flag.value = stored;
    });

    function toggle(): void {
        flag.value = !flag.value;
        writeFlag(key, flag.value);
    }

    return { enabled: readonly(flag), toggle };
}

function readFlag(key: string): boolean | null {
    try {
        const value = window.localStorage.getItem(key);
        return value === null ? null : value === 'true';
    } catch {
        return null;
    }
}

function writeFlag(key: string, value: boolean): void {
    try {
        window.localStorage.setItem(key, String(value));
    } catch {
        // Storage is blocked or full: the value stays in memory for this page.
    }
}
