import { onBeforeUnmount, watch, type Ref } from 'vue';
import { checklistCheckboxTarget, toggleChecklistCheckbox } from '../commands/checklistCommands';

/**
 * Toggles checklist boxes inside the editor. Chromium and WebKit send a click
 * to the box; Firefox sends only pointer events to a form control inside an
 * editable region, so a pointerup that no click follows toggles it instead.
 */
export function useChecklistCheckboxes(
    root: Ref<HTMLElement | null>,
    locked: Ref<boolean>,
    changed: () => void,
): void {
    let pending: HTMLInputElement | null = null;
    let timer = 0;

    function toggle(checkbox: HTMLInputElement): void {
        toggleChecklistCheckbox(checkbox);
        changed();
    }

    function onClick(event: MouseEvent): void {
        const checkbox = root.value && checklistCheckboxTarget(root.value, event);
        if (!checkbox) return;
        pending = null;
        if (locked.value) event.preventDefault();
        else toggle(checkbox);
    }

    function onPointerUp(event: PointerEvent): void {
        const checkbox = root.value && checklistCheckboxTarget(root.value, event);
        if (!checkbox || locked.value) return;
        pending = checkbox;
        window.clearTimeout(timer);
        timer = window.setTimeout(() => {
            if (pending === checkbox) toggle(checkbox);
            pending = null;
        });
    }

    watch(
        root,
        (element, previous) => {
            previous?.removeEventListener('click', onClick);
            previous?.removeEventListener('pointerup', onPointerUp);
            element?.addEventListener('click', onClick);
            element?.addEventListener('pointerup', onPointerUp);
        },
        { immediate: true },
    );
    onBeforeUnmount(() => {
        window.clearTimeout(timer);
        root.value?.removeEventListener('click', onClick);
        root.value?.removeEventListener('pointerup', onPointerUp);
    });
}
