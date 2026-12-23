import './styles/editor.css';
import './styles/toolbar.css';
import './styles/menus.css';
import './styles/dialogs.css';
import './styles/mentions.css';
import './styles/image-resize.css';
import './styles/image-upload.css';
import './styles/merge-tags.css';
import './styles/templates.css';
import './styles/theme.css';

export { default as Editor } from './components/Editor.vue';
export { defaultEditorConfig } from './config/defaultConfig';
export { sanitizeHtml } from './utils/sanitizer';
export type {
    EditorCommandName,
    EditorControls,
    EditorDialogName,
    EditorEmits,
    EditorInit,
    EditorInstance,
    EditorMenuName,
    EditorPluginName,
    EditorProps,
    EditorSelectionFormats,
    EditorToolbarGroup,
    ImageBlobInfo,
    ImageDeleteInfo,
    ImagesDeleteHandler,
    ImagesUploadHandler,
    ImageUploadErrorEvent,
    MentionConfig,
    MentionItem,
    MentionRemoveEvent,
    MentionSearchEvent,
    MentionSelectEvent,
    MergeTagConfig,
    MergeTagItem,
    MergeTagRemoveEvent,
    MergeTagSelectEvent,
    EditorTemplateItem,
    EditorTemplatesConfig,
    TemplateInsertEvent,
} from './types';
