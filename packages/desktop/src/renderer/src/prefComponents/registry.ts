import { t } from '@/i18n'
import english from '../../../../static/locales/en.json'
import { isMac } from '@/util'

export interface PreferenceDefinition {
  category: string
  subTab?: 'editing' | 'markdown' | 'files' | 'tools'
  label: string
  notes?: string
  platform?: 'mac' | 'other'
  aliases?: string[]
  fallback?: string
  section?: 'imageFolder' | 'imageUploader'
}

// IDs are persisted keys where available; auxiliary controls use stable UI IDs.
export const preferenceDefinitions: Record<string, PreferenceDefinition> = {
  "imageInsertAction": { "category": "editor", "subTab": "tools", "label": "preferences.image.defaultBehavior" },
  "defaultOpenMode": {
    "category": "general",
    "label": "readingMode.defaultMode",
    "notes": "readingMode.defaultNote"
  },
  "restoreReadingPosition": {
    "category": "general",
    "label": "preferences.general.restoreReadingPosition"
  },
  "autoSave": {
    "category": "editor",
    "subTab": "files",
    "label": "preferences.general.autoSave.description"
  },
  "autoSaveDelay": {
    "category": "editor",
    "subTab": "files",
    "label": "preferences.general.autoSave.delayDescription"
  },
  "titleBarStyle": {
    "category": "appearance",
    "label": "preferences.general.window.titleBarStyle.title",
    "notes": "preferences.general.window.requiresRestart",
    "platform": "other"
  },
  "hideScrollbar": {
    "category": "appearance",
    "label": "preferences.general.window.hideScrollbars"
  },
  "smoothScrolling": {
    "category": "appearance",
    "label": "preferences.general.window.smoothScrolling",
    "notes": "preferences.general.window.smoothScrollingNote"
  },
  "openFilesInNewWindow": {
    "category": "general",
    "label": "preferences.general.window.openFilesInNewWindow",
    "notes": "preferences.general.window.openFilesInNewWindowNote"
  },
  "openFolderInNewWindow": {
    "category": "general",
    "label": "preferences.general.window.openFoldersInNewWindow",
    "notes": "preferences.general.window.openFoldersInNewWindowNote"
  },
  "zoom": {
    "category": "appearance",
    "label": "preferences.general.window.zoom"
  },
  "tocPosition": {
    "category": "general",
    "label": "preferences.general.sidebar.tocPosition"
  },
  "wordWrapInToc": {
    "category": "general",
    "label": "preferences.general.sidebar.wrapTextInToc"
  },
  "openedFilesInSidebar": {
    "category": "general",
    "label": "preferences.general.sidebar.showOpenedFiles"
  },
  "autoRevealInSidebar": {
    "category": "general",
    "label": "preferences.general.sidebar.autoReveal"
  },
  "openFilesInPreviewMode": {
    "category": "general",
    "label": "preferences.general.sidebar.openFilesInPreviewMode"
  },
  "fileSortBy": {
    "category": "general",
    "label": "preferences.general.sidebar.fileSortBy.title"
  },
  "fileSortOrder": {
    "category": "general",
    "label": "preferences.general.sidebar.fileSortOrder.title"
  },
  "showPandocConvert": {
    "category": "editor",
    "subTab": "tools",
    "label": "preferences.general.pandoc.description"
  },
  "language": {
    "category": "general",
    "label": "preferences.general.language.label"
  },
  "fontSize": {
    "category": "appearance",
    "label": "preferences.editor.textEditor.fontSize"
  },
  "readingPreset": {
    "category": "appearance",
    "label": "readingPreset.title"
  },
  "paragraphSpacing": {
    "category": "appearance",
    "label": "readingPreset.paragraphSpacing"
  },
  "pageMargin": {
    "category": "appearance",
    "label": "readingPreset.pageMargin"
  },
  "lineHeight": {
    "category": "appearance",
    "label": "preferences.editor.textEditor.lineHeight"
  },
  "editorFontFamily": {
    "category": "appearance",
    "label": "preferences.editor.textEditor.fontFamily"
  },
  "codeFontFamily": {
    "category": "appearance",
    "label": "preferences.editor.textEditor.codeFontFamily",
    "notes": "preferences.editor.textEditor.codeFontFamilyNotes"
  },
  "editorLineWidth": {
    "category": "appearance",
    "label": "preferences.editor.textEditor.maxWidth",
    "notes": "preferences.editor.textEditor.maxWidthNotes"
  },
  "documentLayout": {
    "category": "appearance",
    "label": "preferences.editor.textEditor.documentLayout",
    "notes": "preferences.editor.textEditor.documentLayoutNotes"
  },
  "codeFontSize": {
    "category": "appearance",
    "label": "preferences.editor.codeBlock.fontSize"
  },
  "codeBlockLineNumbers": {
    "category": "editor",
    "label": "preferences.editor.codeBlock.showLineNumbers"
  },
  "codeBlockLanguageDetection": {
    "category": "editor",
    "label": "preferences.editor.codeBlock.autoDetectLanguage"
  },
  "semanticHighlighting": {
    "category": "appearance",
    "label": "preferences.editor.textEditor.semanticHighlighting"
  },
  "trimUnnecessaryCodeBlockEmptyLines": {
    "category": "editor",
    "label": "preferences.editor.codeBlock.removeEmptyLines"
  },
  "wrapCodeBlocks": {
    "category": "editor",
    "label": "preferences.editor.misc.wrapCodeBlocks"
  },
  "autoPairBracket": {
    "category": "editor",
    "label": "preferences.editor.writingBehavior.autoCloseBrackets"
  },
  "autoPairMarkdownSyntax": {
    "aliases": ["自动完成 Markdown", "自動完成 Markdown", "Auto complete markdown"],
    "category": "editor",
    "label": "preferences.editor.writingBehavior.autoCompleteMarkdown",
    "notes": "preferences.explanations.markdownPairs"
  },
  "autoPairQuote": {
    "category": "editor",
    "label": "preferences.editor.writingBehavior.autoCloseQuotes"
  },
  "tabSize": {
    "category": "editor",
    "label": "preferences.editor.fileRepresentation.tabWidth",
    "notes": "preferences.editor.fileRepresentation.tabInputNotes"
  },
  "endOfLine": {
    "aliases": ["行分隔符", "行區隔符", "Line separator"],
    "category": "editor",
    "subTab": "files",
    "label": "preferences.editor.fileRepresentation.lineSeparator",
    "notes": "preferences.explanations.lineEndings"
  },
  "defaultEncoding": {
    "category": "editor",
    "subTab": "files",
    "label": "preferences.editor.fileRepresentation.defaultEncoding"
  },
  "autoGuessEncoding": {
    "category": "editor",
    "subTab": "files",
    "label": "preferences.editor.fileRepresentation.autoDetectEncoding"
  },
  "autoNormalizeLineEndings": {
    "category": "editor",
    "subTab": "files",
    "label": "preferences.editor.misc.autoNormalizeLineEndings"
  },
  "trimTrailingNewline": {
    "category": "editor",
    "subTab": "files",
    "label": "preferences.editor.fileRepresentation.trailingNewlines.title"
  },
  "textDirection": {
    "category": "editor",
    "label": "preferences.editor.misc.textDirection.title"
  },
  "hideQuickInsertHint": {
    "category": "editor",
    "label": "preferences.editor.misc.hideQuickInsertHint"
  },
  "hideLinkPopup": {
    "category": "editor",
    "label": "preferences.editor.misc.hideLinkPopup"
  },
  "autoCheck": {
    "aliases": ["自动检查", "自動檢查", "Auto check"],
    "category": "editor",
    "label": "preferences.editor.misc.autoCheck",
    "notes": "preferences.explanations.taskCascade"
  },
  "sourceCodeLineWrapping": {
    "category": "editor",
    "label": "preferences.editor.misc.sourceCodeLineWrapping"
  },
  "lineGuides": {
    "aliases": ["Guias de linha"],
    "category": "editor",
    "label": "preferences.editor.misc.lineGuides"
  },
  "highlightActiveLine": {
    "category": "editor",
    "label": "preferences.editor.misc.highlightActiveLine"
  },
  "sourceCodeLineNumbers": {
    "category": "editor",
    "label": "preferences.editor.misc.sourceCodeLineNumbers"
  },
  "preferLooseListItem": {
    "category": "editor",
    "subTab": "markdown",
    "label": "preferences.markdown.lists.preferLooseListItem"
  },
  "bulletListMarker": {
    "category": "editor",
    "subTab": "markdown",
    "label": "preferences.markdown.lists.bulletListMarker"
  },
  "orderListDelimiter": {
    "category": "editor",
    "subTab": "markdown",
    "label": "preferences.markdown.lists.orderListDelimiter"
  },
  "listIndentation": {
    "category": "editor",
    "subTab": "markdown",
    "label": "preferences.markdown.lists.listIndentation.title"
  },
  "frontmatterType": {
    "category": "editor",
    "subTab": "markdown",
    "label": "preferences.markdown.extensions.frontmatterType.title"
  },
  "cjkEmphasis": {
    "category": "editor",
    "subTab": "markdown",
    "label": "preferences.markdown.compatibility.cjkEmphasis",
    "notes": "preferences.markdown.compatibility.cjkEmphasisNote"
  },
  "superSubScript": {
    "category": "editor",
    "subTab": "markdown",
    "label": "preferences.markdown.extensions.superSubScript"
  },
  "footnote": {
    "category": "editor",
    "subTab": "markdown",
    "label": "preferences.markdown.extensions.footnote"
  },
  "texMathDollars": {
    "category": "editor",
    "subTab": "markdown",
    "label": "preferences.markdown.extensions.texMathDollars"
  },
  "texMathGfm": {
    "category": "editor",
    "subTab": "markdown",
    "label": "preferences.markdown.extensions.texMathGfm"
  },
  "texMathSingleBackslash": {
    "category": "editor",
    "subTab": "markdown",
    "label": "preferences.markdown.extensions.texMathSingleBackslash"
  },
  "texMathDoubleBackslash": {
    "category": "editor",
    "subTab": "markdown",
    "label": "preferences.markdown.extensions.texMathDoubleBackslash"
  },
  "fancyLists": {
    "category": "editor",
    "subTab": "markdown",
    "label": "preferences.markdown.extensions.fancyLists"
  },
  "highlightSyntax": {
    "category": "editor",
    "subTab": "markdown",
    "label": "preferences.markdown.extensions.highlightSyntax"
  },
  "inlineDiff": {
    "category": "editor",
    "subTab": "markdown",
    "label": "preferences.markdown.extensions.inlineDiff"
  },
  "githubAlerts": {
    "category": "editor",
    "subTab": "markdown",
    "label": "preferences.markdown.extensions.githubAlerts"
  },
  "multilineBlockquote": {
    "category": "editor",
    "subTab": "markdown",
    "label": "preferences.markdown.extensions.multilineBlockquote"
  },
  "isHtmlEnabled": {
    "category": "editor",
    "subTab": "markdown",
    "label": "preferences.markdown.compatibility.enableHtml"
  },
  "softNewlineAsSpace": {
    "category": "editor",
    "subTab": "markdown",
    "label": "preferences.markdown.compatibility.softNewlineAsSpace"
  },
  "mermaidLightTheme": {
    "category": "editor",
    "subTab": "markdown",
    "label": "preferences.markdown.diagrams.mermaidLightTheme.title"
  },
  "mermaidDarkTheme": {
    "category": "editor",
    "subTab": "markdown",
    "label": "preferences.markdown.diagrams.mermaidDarkTheme.title"
  },
  "sequenceTheme": {
    "category": "editor",
    "subTab": "markdown",
    "label": "preferences.markdown.diagrams.sequenceTheme.title"
  },
  "remoteImagesEnabled": {
    "category": "privacy",
    "label": "preferences.markdown.diagrams.remoteImagesEnabled.title"
  },
  "automaticUpdateChecks": {
    "category": "updates",
    "label": "preferences.updates.automatic"
  },
  "plantumlOnlineEnabled": {
    "category": "privacy",
    "label": "preferences.markdown.diagrams.plantumlOnlineEnabled.title"
  },
  "plantumlServer": {
    "category": "privacy",
    "label": "preferences.markdown.diagrams.plantumlServer.title"
  },
  "preferHeadingStyle": {
    "category": "editor",
    "subTab": "markdown",
    "label": "preferences.markdown.misc.preferHeadingStyle.title"
  },
  "spellcheckerNoUnderline": {
    "category": "editor",
    "label": "preferences.spellchecker.hideMarksForErrors"
  },
  "followSystemTheme": {
    "category": "appearance",
    "label": "preferences.theme.followSystemTheme"
  },
  "lightModeTheme": {
    "category": "appearance",
    "label": "preferences.theme.lightModeTheme",
    "fallback": "followSystemTheme"
  },
  "darkModeTheme": {
    "category": "appearance",
    "label": "preferences.theme.darkModeTheme",
    "fallback": "followSystemTheme"
  },
  "imagePreferRelativeDirectory": {
    "section": "imageFolder",
    "category": "editor",
    "subTab": "tools",
    "label": "preferences.image.folderSetting.preferRelative"
  },
  "imageRelativeDirectoryName": {
    "section": "imageFolder",
    "category": "editor",
    "subTab": "tools",
    "label": "preferences.image.folderSetting.relativeFolderName"
  },
  "imageRelativeDirectoryBase": {
    "section": "imageFolder",
    "category": "editor",
    "subTab": "tools",
    "label": "preferences.image.folderSetting.relativeCopyLocation"
  },
  "treePathExcludePatterns": {
    "category": "general",
    "label": "preferences.general.sidebar.excludePatterns",
    "notes": "preferences.general.sidebar.excludePatternsNotes"
  },
  "startUpAction": {
    "category": "editor",
    "subTab": "files",
    "label": "preferences.general.startup.action"
  },
  "defaultDirectoryToOpen": {
    "category": "editor",
    "subTab": "files",
    "label": "preferences.general.startup.selectFolder",
    "fallback": "startUpAction"
  },
  "restoreLayoutState": {
    "category": "editor",
    "subTab": "files",
    "label": "preferences.general.startup.restoreLayoutState",
    "notes": "preferences.general.startup.restoreLayoutStateNote"
  },
  "restoreEditors": {
    "category": "editor",
    "subTab": "files",
    "label": "preferences.general.startup.restoreEditors",
    "notes": "preferences.general.startup.restoreEditorsNote"
  },
  "restoreViewState": {
    "category": "editor",
    "subTab": "files",
    "label": "preferences.general.startup.restoreViewState",
    "notes": "preferences.general.startup.restoreViewStateNote"
  },
  "spellcheckerEnabled": {
    "category": "editor",
    "label": "preferences.spellchecker.enableSpellChecking"
  },
  "spellcheckerLanguage": {
    "category": "editor",
    "label": "preferences.spellchecker.defaultLanguage",
    "platform": "other"
  },
  "spellcheckerAutoDetectLanguage": {
    "category": "editor",
    "label": "preferences.spellchecker.autoDetectLanguage",
    "platform": "mac"
  },
  "customDictionary": {
    "category": "editor",
    "label": "preferences.spellchecker.customDictionary.title",
    "platform": "other",
    "fallback": "spellcheckerEnabled"
  },
  "theme": {
    "category": "appearance",
    "label": "preferences.theme.title"
  },
  "documentTheme": {
    "category": "appearance",
    "label": "preferences.theme.documentTheme",
    "fallback": "theme"
  },
  "codeTheme": {
    "category": "appearance",
    "label": "preferences.theme.codeTheme",
    "fallback": "theme"
  },
  "accentColor": {
    "category": "appearance",
    "label": "preferences.theme.accentColor"
  },
  "customCss": {
    "category": "appearance",
    "label": "preferences.theme.customCss"
  },
  "imageUploader": {
    "section": "imageUploader",
    "category": "editor",
    "subTab": "tools",
    "label": "preferences.image.uploader.title"
  },
  "imageFolderPath": {
    "section": "imageFolder",
    "category": "editor",
    "subTab": "tools",
    "label": "preferences.image.folderSetting.globalFolder"
  },
  "cliScript": {
    "section": "imageUploader",
    "category": "editor",
    "subTab": "tools",
    "label": "preferences.image.uploader.scriptLocation",
    "fallback": "imageUploader"
  },
  "fileAssociations": {
    "aliases": [".md", ".markdown", ".mdown", ".mkd", ".mkdn", ".txt", ".text", ".log", ".ini", ".cfg", ".conf", "default apps"],
    "category": "fileAssociations",
    "label": "preferences.categories.fileAssociations",
    "notes": "preferences.fileAssociations.description"
  }
}

export const preferenceLabel = (key: string): string => {
  const definition = preferenceDefinitions[key]
  return definition ? t(definition.label) : key
}
export const preferenceNotes = (key: string): string => {
  const notes = preferenceDefinitions[key]?.notes
  return notes ? t(notes) : ''
}
export const englishText = (path: string): string => {
  let value: unknown = english
  for (const part of path.split('.')) {
    if (!value || typeof value !== 'object') return path
    value = (value as Record<string, unknown>)[part]
  }
  return typeof value === 'string' ? value : path
}
export const isPreferenceAvailable = (definition: PreferenceDefinition): boolean =>
  !definition.platform || (definition.platform === 'mac' ? isMac : !isMac)
