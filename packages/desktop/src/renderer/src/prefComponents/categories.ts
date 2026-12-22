import {
  Setting,
  Brush,
  Edit,
  DocumentCopy,
  Refresh,
  Lock,
  Operation,
  InfoFilled
} from '@element-plus/icons-vue'

export const preferenceCategories = [
  { id: 'general', icon: Setting },
  { id: 'appearance', icon: Brush },
  { id: 'editor', icon: Edit },
  { id: 'fileAssociations', icon: DocumentCopy },
  { id: 'updates', icon: Refresh },
  { id: 'privacy', icon: Lock },
  { id: 'keybindings', icon: Operation },
  { id: 'about', icon: InfoFilled }
] as const

export type PreferenceCategoryId = (typeof preferenceCategories)[number]['id']

export const editorSubTabs = [
  { id: 'editing', labelKey: 'preferences.editorSubTabs.editing' },
  { id: 'markdown', labelKey: 'preferences.editorSubTabs.markdown' },
  { id: 'files', labelKey: 'preferences.editorSubTabs.files' },
  { id: 'tools', labelKey: 'preferences.editorSubTabs.tools' }
] as const

export type EditorSubTabId = (typeof editorSubTabs)[number]['id']

export const generalGroups: Partial<Record<PreferenceCategoryId, readonly string[]>> = {
  general: ['language', 'opening', 'windowOpening', 'navigation'],
  appearance: ['windowAppearance']
}
export const editorGroups: Partial<Record<PreferenceCategoryId, readonly string[]>> = {
  appearance: ['typography']
}
