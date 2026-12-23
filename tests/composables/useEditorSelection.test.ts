import { describe, expect, it } from 'vitest';
import { defineComponent, h, shallowRef, type Ref } from 'vue';
import { useEditorSelection } from '../../src/composables/useEditorSelection';
import { mountComponent } from '../helpers/component';
import { caretAt, mount, selectedText } from '../helpers/editor';

async function setup(root: Ref<HTMLElement | null>) {
    let api: ReturnType<typeof useEditorSelection> | undefined;
    const host = await mountComponent(
        defineComponent({
            setup() {
                api = useEditorSelection(root);
                return () => h('div');
            },
        }),
    );
    return { selection: api as ReturnType<typeof useEditorSelection>, host };
}

function nextFrame(): Promise<void> {
    return new Promise((resolve) => requestAnimationFrame(() => resolve()));
}

describe('useEditorSelection', () => {
    it('saves the selection inside the editor and puts it back later', async () => {
        const root = mount('<p>one [two] three</p>');
        const { selection } = await setup(shallowRef(root));

        selection.save();
        caretAt(root.querySelector('p')?.firstChild as Text, 0);
        expect(selectedText()).toBe('');

        expect(selection.restore()).toBe(true);
        expect(selectedText()).toBe('two');
    });

    it('does not save a selection outside the editor', async () => {
        const root = mount('<p>inside</p>');
        const outside = document.createElement('p');
        outside.textContent = 'outside';
        document.body.append(outside);
        caretAt(outside.firstChild as Text, 2);
        const { selection } = await setup(shallowRef(root));

        selection.save();

        expect(selection.savedRange.value).toBeNull();
        expect(selection.restore()).toBe(false);
        outside.remove();
    });

    it('keeps the last saved range when a later save finds no selection', async () => {
        const root = mount('<p>[kept]</p>');
        const { selection } = await setup(shallowRef(root));
        selection.save();
        document.getSelection()?.removeAllRanges();

        selection.save();

        expect(selection.savedRange.value?.toString()).toBe('kept');
    });

    it('cannot save or restore without an editor element', async () => {
        const { selection } = await setup(shallowRef(null));

        selection.save();

        expect(selection.savedRange.value).toBeNull();
        expect(selection.restore()).toBe(false);
    });

    it('reports the element path and active formats at the caret on the next frame', async () => {
        const root = mount('<p style="text-align: center"><strong>bo|ld</strong></p>');
        const { selection } = await setup(shallowRef(root));
        expect(selection.state.value.path).toBe('p');

        selection.update();
        await nextFrame();

        expect(selection.state.value.path).toBe('p > strong');
        expect(selection.state.value.insideTable).toBe(false);
        expect(selection.state.value.commands.bold).toBe(true);
        expect(selection.state.value.commands.italic).toBe(false);
        expect(selection.state.value.commands.aligncenter).toBe(true);
        expect(selection.savedRange.value?.startOffset).toBe(2);
    });

    it('reports the block, font family and font size at the caret', async () => {
        const root = mount(
            '<h2><span style="font-family: Georgia; font-size: 24pt">ti|tle</span></h2>',
        );
        const { selection } = await setup(shallowRef(root));

        selection.update();
        await nextFrame();

        expect(selection.state.value.formats).toEqual({
            blocks: 'h2',
            fontfamily: 'Georgia',
            fontsize: '24pt',
        });
    });

    it('reports empty formats for plain text', async () => {
        const root = mount('<p>pl|ain</p>');
        const { selection } = await setup(shallowRef(root));

        selection.update();
        await nextFrame();

        expect(selection.state.value.formats).toEqual({
            blocks: 'p',
            fontfamily: '',
            fontsize: '',
        });
    });

    it('reports when the caret is inside a table', async () => {
        const root = mount('<table><tbody><tr><td>ce|ll</td></tr></tbody></table>');
        const { selection } = await setup(shallowRef(root));

        selection.update();
        await nextFrame();

        expect(selection.state.value.insideTable).toBe(true);
        expect(selection.state.value.path).toBe('table > tbody > tr > td');
    });

    it('reports inline code at the caret', async () => {
        const root = mount('<p><code>co|de</code></p>');
        const { selection } = await setup(shallowRef(root));

        selection.update();
        await nextFrame();

        expect(selection.state.value.commands.inlineCode).toBe(true);
    });

    it('reports list commands for the caret list', async () => {
        const root = mount('<ol><li>it|em</li></ol>');
        const { selection } = await setup(shallowRef(root));

        selection.update();
        await nextFrame();

        expect(selection.state.value.commands.numlist).toBe(true);
        expect(selection.state.value.commands.bullist).toBe(false);
    });

    it('drops a pending update when unmounted', async () => {
        const root = mount('<p><em>a|</em></p>');
        const { selection, host } = await setup(shallowRef(root));
        const before = selection.state.value;

        selection.update();
        host.unmount();
        await nextFrame();

        expect(selection.state.value).toBe(before);
    });
});
