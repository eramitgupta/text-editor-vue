import { afterEach, describe, expect, it, vi } from 'vitest';
import { computed, defineComponent, h, nextTick, shallowRef } from 'vue';
import { useMergeTags } from '../../src/composables/useMergeTags';
import { normalizeMergeTagConfig } from '../../src/config/mergeTagConfig';
import type { MergeTagConfig, MergeTagItem } from '../../src/types';
import { mountComponent } from '../helpers/component';
import { caretAt, mount } from '../helpers/editor';

type MergeTags = ReturnType<typeof useMergeTags>;

const TAGS: MergeTagItem[] = [
    { value: 'first_name', name: 'First name', group: 'Contact' },
    { value: 'last_name', name: 'Last name', group: 'Contact' },
    { value: 'company', name: 'Company name', group: 'Account' },
    { value: 'email', name: 'Email address', group: 'Contact' },
];

async function setup(html: string, options: MergeTagConfig = {}) {
    const root = mount(html);
    const config = shallowRef<MergeTagConfig>({ items: TAGS, ...options });
    const locked = shallowRef(false);
    const callbacks = { select: vi.fn(), remove: vi.fn(), change: vi.fn() };
    let api: MergeTags | undefined;
    const host = await mountComponent(
        defineComponent({
            setup() {
                api = useMergeTags(
                    {
                        root: shallowRef(root),
                        config: computed(() => normalizeMergeTagConfig(config.value)),
                        locked: computed(() => locked.value),
                    },
                    callbacks,
                );
                return () => h('div');
            },
        }),
    );
    return { tags: api as MergeTags, root, config, locked, callbacks, host };
}

function key(name: string): KeyboardEvent {
    return new KeyboardEvent('keydown', { key: name, cancelable: true });
}

const TAG_HTML =
    '<span class="erag-merge-tag" data-erag-merge-tag="true" ' +
    'data-erag-merge-tag-value="{{email}}" contenteditable="false">{{email}}</span>';

afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
});

describe('useMergeTags', () => {
    it('opens on {{ with every tag listed', async () => {
        const { tags } = await setup('<p>Dear {{|</p>');

        tags.handleInput();

        expect(tags.isOpen.value).toBe(true);
        expect(tags.query.value).toBe('');
        expect(tags.items.value).toHaveLength(4);
    });

    it('filters the tags by the typed query, prefix matches first', async () => {
        const { tags } = await setup('<p>{{na|</p>');

        tags.handleInput();

        expect(tags.query.value).toBe('na');
        expect(tags.items.value.map((item) => item.value)).toEqual([
            '{{first_name}}',
            '{{last_name}}',
            '{{company}}',
        ]);
    });

    it('matches on the tag value, name and group', async () => {
        const { tags } = await setup('<p>{{acc|</p>');

        tags.handleInput();

        expect(tags.items.value.map((item) => item.value)).toEqual(['{{company}}']);
    });

    it('collapses spaces in the query', async () => {
        const { tags } = await setup('<p>{{ email   addr|</p>');

        tags.handleInput();

        expect(tags.query.value).toBe('email addr');
        expect(tags.items.value.map((item) => item.value)).toEqual(['{{email}}']);
    });

    it('limits the number of listed tags', async () => {
        const { tags } = await setup('<p>{{|</p>', { limit: 2 });

        tags.handleInput();

        expect(tags.items.value).toHaveLength(2);
    });

    it('reads a query that spans formatted text', async () => {
        const { tags } = await setup('<p>{{fi<strong>rs|</strong></p>');

        tags.handleInput();

        expect(tags.query.value).toBe('firs');
        expect(tags.items.value.map((item) => item.value)).toEqual(['{{first_name}}']);
    });

    it('does not open without {{ before the caret or after a closed tag', async () => {
        const { tags } = await setup('<p>{{done}} text|</p>');

        tags.handleInput();

        expect(tags.isOpen.value).toBe(false);
    });

    it('does not open when disabled, locked or inside code', async () => {
        const disabled = await setup('<p>{{|</p>', { enabled: false });
        disabled.tags.handleInput();
        expect(disabled.tags.isOpen.value).toBe(false);

        const locked = await setup('<p>{{|</p>');
        locked.locked.value = true;
        locked.tags.handleInput();
        expect(locked.tags.isOpen.value).toBe(false);

        const code = await setup('<p><code>{{|</code></p>');
        code.tags.handleInput();
        expect(code.tags.isOpen.value).toBe(false);
    });

    it('moves through the tags with the arrow, Home and End keys', async () => {
        const { tags } = await setup('<p>{{|</p>');
        tags.handleInput();

        expect(tags.handleKeydown(key('ArrowUp'))).toBe(true);
        expect(tags.activeIndex.value).toBe(3);
        tags.handleKeydown(key('ArrowDown'));
        expect(tags.activeIndex.value).toBe(0);
        tags.handleKeydown(key('End'));
        expect(tags.activeIndex.value).toBe(3);
        tags.handleKeydown(key('Home'));
        expect(tags.activeIndex.value).toBe(0);
    });

    it('replaces the typed query with the active tag on Enter', async () => {
        const { tags, root, callbacks } = await setup('<p>Dear {{la|</p>');
        tags.handleInput();

        const enter = key('Enter');
        expect(tags.handleKeydown(enter)).toBe(true);

        expect(enter.defaultPrevented).toBe(true);
        const tag = root.querySelector('span.erag-merge-tag');
        expect(tag?.textContent).toBe('{{last_name}}');
        expect(tag?.getAttribute('data-erag-merge-tag-name')).toBe('Last name');
        expect(tag?.getAttribute('contenteditable')).toBe('false');
        expect(root.textContent).toBe('Dear {{last_name}} ');
        expect(callbacks.select).toHaveBeenCalledWith({
            item: { value: '{{last_name}}', name: 'Last name', group: 'Contact' },
            query: 'la',
        });
        expect(callbacks.change).toHaveBeenCalledTimes(1);
        expect(tags.isOpen.value).toBe(false);
    });

    it('replaces a query spanning formatted text', async () => {
        const { tags, root } = await setup('<p>Hi {{fi<strong>rs|</strong></p>');
        tags.handleInput();

        tags.handleKeydown(key('Tab'));

        expect(root.textContent).toBe('Hi {{first_name}} ');
    });

    it('closes on Escape and ignores keys while closed', async () => {
        const { tags } = await setup('<p>{{|</p>');
        expect(tags.handleKeydown(key('Escape'))).toBe(false);
        tags.handleInput();

        const escape = key('Escape');
        expect(tags.handleKeydown(escape)).toBe(true);

        expect(escape.defaultPrevented).toBe(true);
        expect(tags.isOpen.value).toBe(false);
        expect(tags.query.value).toBe('');
    });

    it('lets Enter through when nothing matches', async () => {
        const { tags } = await setup('<p>{{zzz|</p>');
        tags.handleInput();

        expect(tags.isOpen.value).toBe(true);
        expect(tags.handleKeydown(key('Enter'))).toBe(false);
    });

    it('sets the active tag only within range', async () => {
        const { tags } = await setup('<p>{{|</p>');
        tags.handleInput();

        tags.setActiveIndex(2);
        tags.setActiveIndex(10);

        expect(tags.activeIndex.value).toBe(2);
    });

    it('does not insert while locked', async () => {
        const { tags, root, locked, callbacks } = await setup('<p>{{|</p>');
        tags.handleInput();
        locked.value = true;

        tags.select(TAGS[0] as MergeTagItem);

        expect(root.querySelector('.erag-merge-tag')).toBeNull();
        expect(callbacks.select).not.toHaveBeenCalled();
    });

    it('inserts a tag at the caret without a typed query', async () => {
        const { tags, root, callbacks } = await setup('<p>Hello |</p>');

        tags.insert({ value: 'company', name: 'Company' });

        expect(root.textContent).toBe('Hello {{company}} ');
        expect(callbacks.select).toHaveBeenCalledWith({
            item: { value: 'company', name: 'Company' },
            query: '',
        });
        expect(callbacks.change).toHaveBeenCalledTimes(1);
    });

    it('does not insert at a caret outside the editor', async () => {
        const { tags, callbacks } = await setup('<p>Hello</p>');
        const outside = document.createElement('p');
        outside.textContent = 'outside';
        document.body.append(outside);
        caretAt(outside.firstChild as Text, 1);

        tags.insert({ value: 'company' });

        expect(outside.textContent).toBe('outside');
        expect(callbacks.select).not.toHaveBeenCalled();
        outside.remove();
    });

    it('filters again when the caret query changes', async () => {
        const { tags, root } = await setup('<p>{{|</p>');
        tags.handleInput();
        const text = root.querySelector('p')?.firstChild as Text;
        text.data = '{{em';
        caretAt(text, 4);

        tags.handleSelectionChange();

        expect(tags.query.value).toBe('em');
        expect(tags.items.value.map((item) => item.value)).toEqual(['{{email}}']);
        expect(tags.activeIndex.value).toBe(0);
    });

    it('closes when the caret leaves the query', async () => {
        const { tags, root } = await setup('<p>{{|</p><p>next</p>');
        tags.handleInput();

        caretAt(root.lastElementChild?.firstChild as Text, 1);
        tags.handleSelectionChange();

        expect(tags.isOpen.value).toBe(false);
    });

    it('removes a whole tag with Backspace next to it', async () => {
        const { tags, root, callbacks } = await setup(`<p>To ${TAG_HTML}|</p>`);
        const backspace = key('Backspace');

        expect(tags.handleRemoval(backspace)).toBe(true);

        expect(backspace.defaultPrevented).toBe(true);
        expect(root.querySelector('.erag-merge-tag')).toBeNull();
        expect(callbacks.remove).toHaveBeenCalledWith({ item: { value: '{{email}}' } });
        expect(callbacks.change).toHaveBeenCalledTimes(1);
    });

    it('removes a tag after the caret with Delete', async () => {
        const { tags, root } = await setup(`<p>${TAG_HTML}</p>`);
        caretAt(root.querySelector('p') as Element, 0);

        expect(tags.handleRemoval(key('Delete'))).toBe(true);
        expect(root.querySelector('.erag-merge-tag')).toBeNull();
    });

    it('leaves removal keys alone away from tags or while locked', async () => {
        const plain = await setup('<p>text|</p>');
        expect(plain.tags.handleRemoval(key('Backspace'))).toBe(false);

        const locked = await setup(`<p>${TAG_HTML}|</p>`);
        locked.locked.value = true;
        expect(locked.tags.handleRemoval(key('Backspace'))).toBe(false);
        expect(locked.root.querySelector('.erag-merge-tag')).not.toBeNull();
    });

    it('closes when locked or when the configuration changes', async () => {
        const first = await setup('<p>{{|</p>');
        first.tags.handleInput();
        first.locked.value = true;
        await nextTick();
        expect(first.tags.isOpen.value).toBe(false);

        const second = await setup('<p>{{|</p>');
        second.tags.handleInput();
        second.config.value = { items: TAGS.slice(0, 1) };
        await nextTick();
        expect(second.tags.isOpen.value).toBe(false);
    });

    it('closes on a pointerdown outside the dropdown but not inside it', async () => {
        const { tags } = await setup('<p>{{|</p>');
        tags.handleInput();
        const dropdown = document.createElement('div');
        dropdown.innerHTML = '<button>tag</button>';
        document.body.append(dropdown);
        tags.setDropdownElement(dropdown);

        dropdown.firstElementChild?.dispatchEvent(
            new PointerEvent('pointerdown', { bubbles: true }),
        );
        expect(tags.isOpen.value).toBe(true);

        document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
        expect(tags.isOpen.value).toBe(false);
        dropdown.remove();
    });

    it('places the dropdown below the caret, kept inside the window', async () => {
        vi.useFakeTimers();
        vi.spyOn(Range.prototype, 'getBoundingClientRect').mockReturnValue(
            new DOMRect(5, 100, 0, 20),
        );
        const { tags } = await setup('<p>{{|</p>');

        tags.handleInput();
        await vi.advanceTimersByTimeAsync(20);

        expect(tags.positionStyle.value).toEqual({ left: '12px', top: '126px' });
    });

    it('places the dropdown above a caret near the bottom of the window', async () => {
        vi.useFakeTimers();
        vi.spyOn(Range.prototype, 'getBoundingClientRect').mockReturnValue(
            new DOMRect(100, 700, 0, 20),
        );
        const { tags } = await setup('<p>{{|</p>');

        tags.handleInput();
        await vi.advanceTimersByTimeAsync(20);

        expect(tags.positionStyle.value).toEqual({ left: '100px', top: `${700 - 260 - 6}px` });
    });
});
