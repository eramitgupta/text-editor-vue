import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { computed, defineComponent, h, nextTick, shallowRef } from 'vue';
import { useMentions } from '../../src/composables/useMentions';
import { normalizeMentionConfig } from '../../src/config/mentionConfig';
import type { MentionConfig, MentionItem } from '../../src/types';
import { mountComponent } from '../helpers/component';
import { caretAt, mount } from '../helpers/editor';

type Mentions = ReturnType<typeof useMentions>;

const PEOPLE: MentionItem[] = [
    { id: 1, label: 'John Smith', description: 'Engineer' },
    { id: 2, label: 'Jane Doe', description: 'Designer' },
    { id: 3, label: 'Bob Johnson', description: 'Manager' },
    { id: 4, label: 'Alice', description: 'Writer' },
];

async function setup(html: string, options: MentionConfig = {}) {
    const root = mount(html);
    const config = shallowRef<MentionConfig>({ enabled: true, items: PEOPLE, ...options });
    const locked = shallowRef(false);
    const callbacks = { search: vi.fn(), select: vi.fn(), remove: vi.fn(), change: vi.fn() };
    let api: Mentions | undefined;
    const host = await mountComponent(
        defineComponent({
            setup() {
                api = useMentions(
                    {
                        root: shallowRef(root),
                        config: computed(() => normalizeMentionConfig(config.value)),
                        locked: computed(() => locked.value),
                    },
                    callbacks,
                );
                return () => h('div');
            },
        }),
    );
    return { mentions: api as Mentions, root, config, locked, callbacks, host };
}

function key(name: string): KeyboardEvent {
    return new KeyboardEvent('keydown', { key: name, cancelable: true });
}

async function search(mentions: Mentions): Promise<void> {
    mentions.handleInput();
    await vi.advanceTimersByTimeAsync(250);
}

function deferred<T>() {
    let resolve!: (value: T) => void;
    let reject!: (reason: unknown) => void;
    const promise = new Promise<T>((done, fail) => {
        resolve = done;
        reject = fail;
    });
    return { promise, resolve, reject };
}

beforeEach(() => {
    vi.useFakeTimers();
});

afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
});

describe('useMentions', () => {
    it('opens on @ and loads matching items after the debounce', async () => {
        const { mentions, callbacks } = await setup('<p>Hi @jo|</p>');

        mentions.handleInput();
        expect(mentions.isOpen.value).toBe(true);
        expect(mentions.query.value).toBe('jo');
        expect(mentions.state.value).toBe('loading');
        expect(callbacks.search).not.toHaveBeenCalled();

        await vi.advanceTimersByTimeAsync(200);

        expect(callbacks.search).toHaveBeenCalledWith({ query: 'jo' });
        expect(mentions.state.value).toBe('results');
        expect(mentions.items.value.map((item) => item.id)).toEqual([1, 3]);
    });

    it('lists items that start with the query before those that contain it', async () => {
        const { mentions } = await setup('<p>@a|</p>');

        await search(mentions);

        expect(mentions.items.value.map((item) => item.label)).toEqual([
            'Alice',
            'Jane Doe',
            'Bob Johnson',
        ]);
    });

    it('matches on the description and value too', async () => {
        const { mentions } = await setup('<p>@desi|</p>');

        await search(mentions);

        expect(mentions.items.value.map((item) => item.id)).toEqual([2]);
    });

    it('keeps the configured order among equally good matches', async () => {
        const { mentions } = await setup('<p>@j|</p>');

        await search(mentions);

        expect(mentions.items.value.map((item) => item.id)).toEqual([1, 2, 3]);
    });

    it('shows every item for a bare @, up to the limit', async () => {
        const { mentions } = await setup('<p>@|</p>', { limit: 2 });

        await search(mentions);

        expect(mentions.items.value.map((item) => item.id)).toEqual([1, 2]);
    });

    it('reports an empty state when nothing matches', async () => {
        const { mentions } = await setup('<p>@zzz|</p>');

        await search(mentions);

        expect(mentions.isOpen.value).toBe(true);
        expect(mentions.state.value).toBe('empty');
        expect(mentions.items.value).toEqual([]);
    });

    it('does not open without an @ query at the caret', async () => {
        const { mentions } = await setup('<p>email@test|</p>');

        mentions.handleInput();

        expect(mentions.isOpen.value).toBe(false);
    });

    it('waits for the minimum number of characters', async () => {
        const { mentions } = await setup('<p>@j|</p>', { minimumCharacters: 2 });

        mentions.handleInput();

        expect(mentions.isOpen.value).toBe(false);
        expect(mentions.query.value).toBe('j');
    });

    it('does not open when mentions are disabled or the editor is locked', async () => {
        const disabled = await setup('<p>@j|</p>', { enabled: false });
        disabled.mentions.handleInput();
        expect(disabled.mentions.isOpen.value).toBe(false);

        const locked = await setup('<p>@j|</p>');
        locked.locked.value = true;
        locked.mentions.handleInput();
        expect(locked.mentions.isOpen.value).toBe(false);
    });

    it('does not open inside links or code', async () => {
        const { mentions } = await setup('<p><code>@j|</code></p>');

        mentions.handleInput();

        expect(mentions.isOpen.value).toBe(false);
    });

    it('moves through the items with the arrow, Home and End keys', async () => {
        const { mentions } = await setup('<p>@|</p>');
        await search(mentions);

        const down = key('ArrowDown');
        expect(mentions.handleKeydown(down)).toBe(true);
        expect(down.defaultPrevented).toBe(true);
        expect(mentions.activeIndex.value).toBe(1);
        mentions.handleKeydown(key('End'));
        expect(mentions.activeIndex.value).toBe(3);
        mentions.handleKeydown(key('ArrowDown'));
        expect(mentions.activeIndex.value).toBe(0);
        mentions.handleKeydown(key('ArrowUp'));
        expect(mentions.activeIndex.value).toBe(3);
        mentions.handleKeydown(key('Home'));
        expect(mentions.activeIndex.value).toBe(0);
    });

    it('inserts the active item on Enter', async () => {
        const { mentions, root, callbacks } = await setup('<p>Hi @ja|</p>');
        await search(mentions);

        const enter = key('Enter');
        expect(mentions.handleKeydown(enter)).toBe(true);

        expect(enter.defaultPrevented).toBe(true);
        const mention = root.querySelector('span.erag-mention');
        expect(mention?.textContent).toBe('@Jane Doe');
        expect(mention?.getAttribute('data-erag-mention-id')).toBe('2');
        expect(mention?.getAttribute('contenteditable')).toBe('false');
        expect(root.textContent).toBe('Hi @Jane Doe ');
        expect(callbacks.select).toHaveBeenCalledWith({
            item: PEOPLE[1],
            query: 'ja',
        });
        expect(callbacks.change).toHaveBeenCalledTimes(1);
        expect(mentions.isOpen.value).toBe(false);
    });

    it('inserts the active item on Tab', async () => {
        const { mentions, root } = await setup('<p>@|</p>');
        await search(mentions);
        mentions.setActiveIndex(3);

        mentions.handleKeydown(key('Tab'));

        expect(root.querySelector('.erag-mention')?.textContent).toBe('@Alice');
    });

    it('stores the item value on the inserted mention', async () => {
        const { mentions, root } = await setup('<p>@|</p>', {
            items: [{ id: 'u1', label: 'Sam', value: 'sam@example.test' }],
        });
        await search(mentions);

        mentions.select(mentions.items.value[0] as MentionItem);

        expect(root.querySelector('.erag-mention')?.getAttribute('data-erag-mention-value')).toBe(
            'sam@example.test',
        );
    });

    it('closes on Escape', async () => {
        const { mentions } = await setup('<p>@j|</p>');
        await search(mentions);

        const escape = key('Escape');
        expect(mentions.handleKeydown(escape)).toBe(true);

        expect(escape.defaultPrevented).toBe(true);
        expect(mentions.isOpen.value).toBe(false);
    });

    it('leaves keys alone while closed or for other keys', async () => {
        const { mentions } = await setup('<p>@j|</p>');
        expect(mentions.handleKeydown(key('ArrowDown'))).toBe(false);

        await search(mentions);

        expect(mentions.handleKeydown(key('a'))).toBe(false);
    });

    it('ignores navigation keys while there are no items', async () => {
        const { mentions } = await setup('<p>@zzz|</p>');
        await search(mentions);

        expect(mentions.handleKeydown(key('Enter'))).toBe(false);
    });

    it('sets the active item only within range', async () => {
        const { mentions } = await setup('<p>@|</p>');
        await search(mentions);

        mentions.setActiveIndex(2);
        mentions.setActiveIndex(9);
        mentions.setActiveIndex(-1);

        expect(mentions.activeIndex.value).toBe(2);
    });

    it('does not insert while locked', async () => {
        const { mentions, root, locked, callbacks } = await setup('<p>@j|</p>');
        await search(mentions);
        const item = mentions.items.value[0] as MentionItem;
        locked.value = true;

        mentions.select(item);

        expect(root.querySelector('.erag-mention')).toBeNull();
        expect(callbacks.select).not.toHaveBeenCalled();
    });

    it('searches again when the caret query changes', async () => {
        const { mentions, root } = await setup('<p>@j|</p>');
        await search(mentions);
        const text = root.querySelector('p')?.firstChild as Text;
        text.data = '@ja';
        caretAt(text, 3);

        mentions.handleSelectionChange();
        expect(mentions.state.value).toBe('loading');
        await vi.advanceTimersByTimeAsync(250);

        expect(mentions.query.value).toBe('ja');
        expect(mentions.items.value.map((item) => item.id)).toEqual([2]);
    });

    it('closes when the caret leaves the query', async () => {
        const { mentions, root } = await setup('<p>@j|</p><p>other</p>');
        await search(mentions);

        caretAt(root.lastElementChild?.firstChild as Text, 2);
        mentions.handleSelectionChange();

        expect(mentions.isOpen.value).toBe(false);
    });

    it('loads items from an async source with an abort signal', async () => {
        const source = vi.fn(async (query: string) =>
            PEOPLE.filter((person) => person.label.toLowerCase().includes(query)),
        );
        const { mentions } = await setup('<p>@ali|</p>', { items: source });

        await search(mentions);

        expect(source).toHaveBeenCalledWith('ali', expect.any(AbortSignal));
        expect(mentions.items.value.map((item) => item.id)).toEqual([4]);
    });

    it('keeps only the results of the latest query', async () => {
        const first = deferred<MentionItem[]>();
        const signals: AbortSignal[] = [];
        const source = vi.fn((query: string, signal: AbortSignal) => {
            signals.push(signal);
            return query === 'j' ? first.promise : Promise.resolve([PEOPLE[1] as MentionItem]);
        });
        const { mentions, root } = await setup('<p>@j|</p>', { items: source });
        await search(mentions);
        const text = root.querySelector('p')?.firstChild as Text;
        text.data = '@ja';
        caretAt(text, 3);

        mentions.handleInput();
        await vi.advanceTimersByTimeAsync(250);
        first.resolve([PEOPLE[0] as MentionItem]);
        await vi.advanceTimersByTimeAsync(0);

        expect(signals[0]?.aborted).toBe(true);
        expect(mentions.items.value.map((item) => item.id)).toEqual([2]);
    });

    it('reuses cached results for a repeated query', async () => {
        const source = vi.fn(async () => [PEOPLE[0] as MentionItem]);
        const { mentions } = await setup('<p>@jo|</p>', { items: source });
        await search(mentions);
        mentions.close();

        mentions.handleInput();

        expect(source).toHaveBeenCalledTimes(1);
        expect(mentions.state.value).toBe('results');
    });

    it('shows an error state when the source fails and retries on request', async () => {
        const source = vi
            .fn()
            .mockRejectedValueOnce(new Error('offline'))
            .mockResolvedValueOnce([PEOPLE[0]]);
        const { mentions } = await setup('<p>@jo|</p>', { items: source });

        await search(mentions);
        expect(mentions.state.value).toBe('error');
        expect(mentions.items.value).toEqual([]);

        mentions.retry();
        await vi.advanceTimersByTimeAsync(0);

        expect(source).toHaveBeenCalledTimes(2);
        expect(mentions.state.value).toBe('results');
    });

    it('removes a whole mention with Backspace next to it', async () => {
        const { mentions, root, callbacks } = await setup(
            '<p>Hi <span class="erag-mention" data-erag-mention="true" data-erag-mention-id="7" ' +
                'data-erag-mention-label="Sam" contenteditable="false">@Sam</span>|</p>',
        );
        const backspace = key('Backspace');

        expect(mentions.handleRemoval(backspace)).toBe(true);

        expect(backspace.defaultPrevented).toBe(true);
        expect(root.querySelector('.erag-mention')).toBeNull();
        expect(callbacks.remove).toHaveBeenCalledWith({ item: { id: 7, label: 'Sam' } });
        expect(callbacks.change).toHaveBeenCalledTimes(1);
    });

    it('removes a mention after the caret with Delete', async () => {
        const { mentions, root } = await setup(
            '<p>|<span class="erag-mention" data-erag-mention="true" data-erag-mention-id="x" ' +
                'data-erag-mention-label="X" contenteditable="false">@X</span></p>',
        );
        caretAt(root.querySelector('p') as Element, 0);

        expect(mentions.handleRemoval(key('Delete'))).toBe(true);
        expect(root.querySelector('.erag-mention')).toBeNull();
    });

    it('leaves Backspace alone when no mention is next to the caret', async () => {
        const { mentions, callbacks } = await setup('<p>text|</p>');

        expect(mentions.handleRemoval(key('Backspace'))).toBe(false);
        expect(mentions.handleRemoval(key('a'))).toBe(false);
        expect(callbacks.remove).not.toHaveBeenCalled();
    });

    it('closes when the editor is locked', async () => {
        const { mentions, locked } = await setup('<p>@j|</p>');
        await search(mentions);

        locked.value = true;
        await nextTick();

        expect(mentions.isOpen.value).toBe(false);
    });

    it('closes when the configuration changes', async () => {
        const { mentions, config } = await setup('<p>@j|</p>');
        await search(mentions);

        config.value = { enabled: true, items: PEOPLE.slice(0, 1) };
        await nextTick();

        expect(mentions.isOpen.value).toBe(false);
    });

    it('closes on a pointerdown outside the dropdown but not inside it', async () => {
        const { mentions } = await setup('<p>@j|</p>');
        await search(mentions);
        const dropdown = document.createElement('div');
        const option = document.createElement('button');
        dropdown.append(option);
        document.body.append(dropdown);
        mentions.setDropdownElement(dropdown);

        option.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
        expect(mentions.isOpen.value).toBe(true);

        document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
        expect(mentions.isOpen.value).toBe(false);
        dropdown.remove();
    });

    it('places the dropdown below the caret', async () => {
        vi.spyOn(Range.prototype, 'getBoundingClientRect').mockReturnValue(
            new DOMRect(100, 180, 0, 20),
        );
        const { mentions } = await setup('<p>@j|</p>');

        mentions.handleInput();
        await vi.advanceTimersByTimeAsync(20);

        expect(mentions.positionStyle.value).toEqual({ left: '100px', top: '206px' });
    });

    it('places the dropdown above a caret near the bottom of the window', async () => {
        vi.spyOn(Range.prototype, 'getBoundingClientRect').mockReturnValue(
            new DOMRect(2000, 700, 0, 20),
        );
        const { mentions } = await setup('<p>@j|</p>');

        mentions.handleInput();
        await vi.advanceTimersByTimeAsync(20);

        expect(mentions.positionStyle.value).toEqual({
            left: `${window.innerWidth - 280 - 12}px`,
            top: `${700 - 320 - 6}px`,
        });
    });

    it('shows a hover card for a mention under the pointer', async () => {
        const { mentions, root } = await setup(
            '<p><span class="erag-mention" data-erag-mention="true" data-erag-mention-id="2" ' +
                'data-erag-mention-label="Jane Doe" contenteditable="false">@Jane Doe</span> x</p>',
        );
        const mention = root.querySelector('.erag-mention') as HTMLElement;

        mention.dispatchEvent(new PointerEvent('pointerover', { bubbles: true }));
        expect(mentions.hoverItem.value).toEqual({
            id: 2,
            label: 'Jane Doe',
            description: 'Designer',
        });

        mention.dispatchEvent(
            new PointerEvent('pointerout', { bubbles: true, relatedTarget: root }),
        );
        expect(mentions.hoverItem.value).toBeNull();
    });

    it('shows the stored details of a mention unknown to the configuration', async () => {
        const { mentions, root } = await setup(
            '<p><span class="erag-mention" data-erag-mention="true" data-erag-mention-id="99" ' +
                'data-erag-mention-label="Guest" data-erag-mention-value="g" ' +
                'contenteditable="false">@Guest</span></p>',
        );

        root.querySelector('.erag-mention')?.dispatchEvent(
            new PointerEvent('pointerover', { bubbles: true }),
        );

        expect(mentions.hoverItem.value).toEqual({ id: 99, label: 'Guest', value: 'g' });
    });

    it('stops listening to the page once unmounted', async () => {
        const { mentions, root, host } = await setup(
            '<p><span class="erag-mention" data-erag-mention="true" data-erag-mention-id="2" ' +
                'data-erag-mention-label="Jane Doe" contenteditable="false">@Jane Doe</span></p>',
        );
        host.unmount();

        root.querySelector('.erag-mention')?.dispatchEvent(
            new PointerEvent('pointerover', { bubbles: true }),
        );

        expect(mentions.hoverItem.value).toBeNull();
    });
});
