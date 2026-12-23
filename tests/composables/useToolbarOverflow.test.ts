import { afterEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, h, nextTick, shallowRef } from 'vue';
import { useToolbarOverflow } from '../../src/composables/useToolbarOverflow';
import { mountComponent } from '../helpers/component';

type Overflow = ReturnType<typeof useToolbarOverflow>;

interface ToolbarLayout {
    width: number;
    groups: number[];
    start?: number;
    end?: number;
    overflowX?: string;
    padding?: number;
}

function toolbar(layout: ToolbarLayout): HTMLElement {
    const element = document.createElement('div');
    Object.defineProperty(element, 'clientWidth', { configurable: true, value: layout.width });
    const sized = (width: number): HTMLElement => {
        const child = document.createElement('div');
        child.getBoundingClientRect = () => new DOMRect(0, 0, width, 30);
        return child;
    };
    if (layout.start !== undefined) {
        element.append(sized(layout.start));
        element.lastElementChild?.setAttribute('data-erag-toolbar-start', '');
    }
    layout.groups.forEach((width, index) => {
        const group = sized(width);
        group.dataset.eragToolbarGroupIndex = String(index);
        element.append(group);
    });
    if (layout.end !== undefined) {
        element.append(sized(layout.end));
        element.lastElementChild?.setAttribute('data-erag-toolbar-end', '');
    }
    document.body.append(element);
    vi.spyOn(window, 'getComputedStyle').mockReturnValue({
        overflowX: layout.overflowX ?? 'visible',
        paddingInlineStart: `${layout.padding ?? 0}px`,
        paddingInlineEnd: `${layout.padding ?? 0}px`,
    } as CSSStyleDeclaration);
    return element;
}

async function setup(layout: ToolbarLayout) {
    const container = shallowRef<HTMLElement | null>(toolbar(layout));
    const itemCount = shallowRef(layout.groups.length);
    const layoutKey = shallowRef('a');
    let api: Overflow | undefined;
    await mountComponent(
        defineComponent({
            setup() {
                api = useToolbarOverflow(container, itemCount, layoutKey);
                return () => h('div');
            },
        }),
    );
    await settle();
    return { overflow: api as Overflow, container, itemCount, layoutKey };
}

async function settle(): Promise<void> {
    await nextTick();
    await nextTick();
}

afterEach(() => {
    vi.restoreAllMocks();
});

describe('useToolbarOverflow', () => {
    it('shows every group when they fit', async () => {
        const { overflow } = await setup({ width: 400, groups: [100, 100, 100] });

        expect(overflow.visibleCount.value).toBe(3);
    });

    it('moves the groups that do not fit, leaving room for the more button', async () => {
        const { overflow } = await setup({ width: 300, groups: [100, 100, 100, 100] });

        expect(overflow.visibleCount.value).toBe(2);
    });

    it('takes the padding and the start and end parts off the room', async () => {
        const { overflow } = await setup({
            width: 450,
            groups: [100, 100, 100],
            padding: 10,
            start: 80,
            end: 80,
        });

        expect(overflow.visibleCount.value).toBe(2);
    });

    it('can hide every group in a very narrow toolbar', async () => {
        const { overflow } = await setup({ width: 30, groups: [100, 100] });

        expect(overflow.visibleCount.value).toBe(0);
    });

    it('shows every group in a scrolling toolbar', async () => {
        const { overflow } = await setup({
            width: 100,
            groups: [100, 100, 100],
            overflowX: 'auto',
        });

        expect(overflow.visibleCount.value).toBe(3);
    });

    it('waits until every group has been measured', async () => {
        const { overflow } = await setup({ width: 100, groups: [100, 0, 100] });

        expect(overflow.visibleCount.value).toBe(3);
    });

    it('measures again on request after the toolbar narrows', async () => {
        const { overflow, container } = await setup({ width: 400, groups: [100, 100, 100] });
        Object.defineProperty(container.value as HTMLElement, 'clientWidth', { value: 200 });

        await overflow.measure();

        expect(overflow.visibleCount.value).toBe(1);
    });

    it('measures again when the window resizes', async () => {
        const { overflow, container } = await setup({ width: 400, groups: [100, 100, 100] });
        Object.defineProperty(container.value as HTMLElement, 'clientWidth', { value: 200 });

        window.dispatchEvent(new Event('resize'));
        await settle();

        expect(overflow.visibleCount.value).toBe(1);
    });

    it('remembers the width of groups that are no longer rendered', async () => {
        const { overflow, container } = await setup({ width: 250, groups: [100, 100, 100] });
        expect(overflow.visibleCount.value).toBe(2);
        container.value?.lastElementChild?.remove();
        Object.defineProperty(container.value as HTMLElement, 'clientWidth', { value: 400 });

        await overflow.measure();

        expect(overflow.visibleCount.value).toBe(3);
    });

    it('starts again from every group when the items change', async () => {
        const { overflow, container, itemCount } = await setup({
            width: 250,
            groups: [100, 100, 100],
        });
        expect(overflow.visibleCount.value).toBe(2);
        container.value?.lastElementChild?.remove();

        itemCount.value = 2;
        await settle();

        expect(overflow.visibleCount.value).toBe(2);
    });

    it('starts again when the layout changes', async () => {
        const { overflow, container, layoutKey } = await setup({
            width: 250,
            groups: [100, 100, 100],
        });
        container.value?.querySelectorAll('[data-erag-toolbar-group-index]').forEach((group) => {
            (group as HTMLElement).getBoundingClientRect = () => new DOMRect(0, 0, 50, 30);
        });

        layoutKey.value = 'b';
        await settle();

        expect(overflow.visibleCount.value).toBe(3);
    });
});
