import type { ApplicationMenuState } from '@/store/editor'

export interface FormatAction {
  event: 'format' | 'paragraph'
  type: string
}

export interface ActionState {
  active: boolean
  available: boolean
}

// Panel action type to the key the menu state reports for that block.
const BLOCK_KEYS: Record<string, string> = {
  'heading 1': 'h1',
  'heading 2': 'h2',
  'heading 3': 'h3',
  'heading 4': 'h4',
  'heading 5': 'h5',
  'heading 6': 'h6',
  'ul-bullet': 'ul',
  'ol-bullet': 'ol',
  'ul-task': 'task',
  blockquote: 'blockquote',
  hr: 'hr',
  mathblock: 'multiplemath',
  html: 'html',
  'front-matter': 'frontmatter'
}
const ACROSS_BLOCKS = ['pre', 'blockquote', 'ul-bullet', 'ol-bullet', 'ul-task']

/**
 * Whether the application menu would check and enable the same command for this
 * caret, so both surfaces agree (main/menu/actions/paragraph.ts and format.ts).
 */
export const actionState = (
  { event, type }: FormatAction,
  menu: ApplicationMenuState | null,
  formats: Record<string, boolean>
): ActionState => {
  if (!menu) return { active: false, available: true }
  const { affiliation, isTable, isDisabled, isMultiline, isCodeFences, isCodeContent } = menu
  // Code, math, HTML, front matter and diagrams take no formatting. Tables keep the inline kind.
  const literal = isCodeFences && !isDisabled
  if (event === 'format') {
    return {
      active: !!formats[type],
      available: !literal && !(isMultiline && (type === 'link' || type === 'image'))
    }
  }
  const inCode = Object.keys(affiliation).some((key) => /code$/.test(key))
  const block = BLOCK_KEYS[type]
  let active = !!block && !!affiliation[block]
  if (type === 'table') active = isTable
  if (type === 'pre') active = inCode || !!affiliation.pre
  // A GitHub alert is its own kind of quote, as in the menu.
  if (type === 'blockquote' && menu.alertType) active = false
  let available = true
  if (isDisabled) available = false
  else if (literal) available = type === 'pre' && isCodeContent && inCode
  else if (isMultiline) available = ACROSS_BLOCKS.includes(type)
  if (type === 'front-matter' && menu.hasFrontMatter) available = false
  return { active, available }
}
