import { computed, type Ref } from 'vue';
import type { WordCountData } from '../types';
import { getDetailedContentCounts, getDetailedTextCounts } from '../utils/html';

const NO_COUNTS = { words: 0, characters: 0, charactersWithoutSpaces: 0 };

/**
 * Counts for the word count dialog. They are worked out only while `active` is true,
 * so typing in a long document does not recount it on every key.
 */
export function useWordCount(
    root: Ref<HTMLElement | null>,
    selectedRange: Ref<Range | null>,
    active: Ref<boolean>,
) {
    return computed<WordCountData>(() => {
        if (!active.value) return { document: NO_COUNTS, selection: NO_COUNTS };
        return {
            document: root.value ? getDetailedContentCounts(root.value) : NO_COUNTS,
            selection: getDetailedTextCounts(selectedRange.value?.toString() ?? ''),
        };
    });
}
