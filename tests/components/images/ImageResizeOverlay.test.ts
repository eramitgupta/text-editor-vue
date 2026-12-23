import { describe, expect, it } from 'vitest';
import ImageResizeOverlay from '../../../src/components/images/ImageResizeOverlay.vue';
import { mountComponent } from '../../helpers/component';

const box = { top: 5, left: 6, width: 200, height: 100 };

function base(props: Record<string, unknown> = {}): Record<string, unknown> {
    return { box, deleting: false, deleteError: '', deleteFromServer: false, ...props };
}

function deleteButton(element: HTMLElement): HTMLButtonElement {
    return element.querySelector('.erag-image-resize__delete') as HTMLButtonElement;
}

describe('ImageResizeOverlay', () => {
    it('covers the image box', async () => {
        const { element } = await mountComponent(ImageResizeOverlay, base());
        const overlay = element.querySelector('.erag-image-resize') as HTMLElement;
        expect([
            overlay.style.top,
            overlay.style.left,
            overlay.style.width,
            overlay.style.height,
        ]).toEqual(['5px', '6px', '200px', '100px']);
    });

    it('offers a resize handle in each corner and emits resizeStart', async () => {
        const { element, emitted } = await mountComponent(ImageResizeOverlay, base());
        const handles = [...element.querySelectorAll<HTMLElement>('.erag-image-resize__handle')];
        expect(handles.map((handle) => handle.getAttribute('aria-label'))).toEqual([
            'Resize image from north west',
            'Resize image from north east',
            'Resize image from south west',
            'Resize image from south east',
        ]);
        const event = new PointerEvent('pointerdown');
        handles[1]?.dispatchEvent(event);
        expect(emitted.resizeStart).toEqual([[event, 'north-east']]);
    });

    it('labels delete for the editor or the server', async () => {
        const { element, setProps } = await mountComponent(ImageResizeOverlay, base());
        expect(deleteButton(element).getAttribute('aria-label')).toBe('Delete image from editor');
        await setProps({ deleteFromServer: true });
        expect(deleteButton(element).getAttribute('aria-label')).toBe('Delete from server');
        expect(deleteButton(element).dataset.eragTooltip).toBe('Delete from server');
    });

    it('emits delete without starting a resize or moving the selection', async () => {
        const { element, emitted } = await mountComponent(ImageResizeOverlay, base());
        const down = new PointerEvent('pointerdown', { cancelable: true, bubbles: true });
        deleteButton(element).dispatchEvent(down);
        deleteButton(element).click();
        expect(down.defaultPrevented).toBe(true);
        expect(emitted.delete).toHaveLength(1);
        expect(emitted.resizeStart).toBeUndefined();
    });

    it('is busy and disabled while deleting', async () => {
        const { element, emitted } = await mountComponent(
            ImageResizeOverlay,
            base({ deleting: true }),
        );
        expect(deleteButton(element).disabled).toBe(true);
        expect(deleteButton(element).getAttribute('aria-busy')).toBe('true');
        expect(deleteButton(element).classList.contains('erag-is-loading')).toBe(true);
        deleteButton(element).click();
        expect(emitted.delete).toBeUndefined();
    });

    it('shows the delete error as its label', async () => {
        const { element } = await mountComponent(
            ImageResizeOverlay,
            base({ deleteError: 'Server refused', deleteFromServer: true }),
        );
        expect(deleteButton(element).getAttribute('aria-label')).toBe('Server refused');
        expect(deleteButton(element).classList.contains('erag-has-error')).toBe(true);
    });
});
