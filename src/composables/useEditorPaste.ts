import { shallowRef, type ComputedRef } from 'vue';
import { insertImage } from '../commands/insertCommands';
import type { ImageUploadErrorEvent, ResolvedEditorInit } from '../types';
import { cleanPastedHtml, escapeHtml, insertAtSelection } from '../utils/html';
import type { useEditor } from './useEditor';
import type { useEditorSelection } from './useEditorSelection';
import { useEditorUpload } from './useEditorUpload';

interface EditorPasteOptions {
    editor: ReturnType<typeof useEditor>;
    selection: ReturnType<typeof useEditorSelection>;
    config: ComputedRef<ResolvedEditorInit>;
    locked: ComputedRef<boolean>;
    emitPaste: (event: ClipboardEvent) => void;
    emitUploadError: (event: ImageUploadErrorEvent) => void;
    onChange: () => void;
}

export function useEditorPaste(options: EditorPasteOptions) {
    const { upload, cancel } = useEditorUpload(options.config);
    /** The last pasted image upload failure, shown until dismissed or the next paste. */
    const uploadError = shallowRef('');

    async function handlePaste(event: ClipboardEvent): Promise<void> {
        options.emitPaste(event);
        uploadError.value = '';
        const root = options.editor.root.value;
        if (options.locked.value || !root) {
            event.preventDefault();
            return;
        }

        const image = [...(event.clipboardData?.files ?? [])].find((file) =>
            file.type.startsWith('image/'),
        );
        if (image && options.config.value.pasteImages && options.config.value.automaticUploads) {
            event.preventDefault();
            options.selection.save();
            try {
                const url = await upload(image);
                options.selection.restore();
                insertImage(
                    root,
                    { src: url, alt: image.name, width: '', height: '' },
                    options.config.value.relativeUrls,
                    options.config.value.imageDefaultWidth,
                );
                options.onChange();
            } catch (error) {
                uploadError.value =
                    error instanceof Error && error.message
                        ? error.message
                        : 'Image upload failed.';
                options.emitUploadError({ file: image, message: uploadError.value });
            } finally {
                cancel();
            }
            return;
        }

        const html = event.clipboardData?.getData('text/html');
        const text = event.clipboardData?.getData('text/plain') ?? '';
        event.preventDefault();
        options.selection.restore();
        insertAtSelection(
            root,
            html
                ? cleanPastedHtml(options.editor.clean(html))
                : escapeHtml(text).replaceAll('\n', '<br>'),
        );
        options.onChange();
    }

    function dismissUploadError(): void {
        uploadError.value = '';
    }

    return { handlePaste, uploadError, dismissUploadError };
}
