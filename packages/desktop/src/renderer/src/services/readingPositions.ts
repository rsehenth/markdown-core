/**
 * Where each closed document was last read. Stays in this profile's local
 * storage; the document files are never touched.
 */
import type { DocumentViewState } from '@shared/types/files'
import { normalizeRenderedAnchor, normalizeSourceAnchor } from '@shared/readingAnchor'

export const POSITIONS_KEY = 'markdownCore.readingPositions'
export const POSITIONS_LIMIT = 200

type Entry = [string, DocumentViewState]

const isEntry = (entry: unknown): entry is Entry => {
  if (!Array.isArray(entry) || typeof entry[0] !== 'string') return false
  const view = entry[1] as Partial<DocumentViewState> | null
  return (
    typeof view?.contentSha256 === 'string' &&
    Number.isFinite(view.renderedScrollTopPx) &&
    Number.isFinite(view.sourceScrollTopPx) &&
    Array.isArray(view.collapsedOutlineKeys)
  )
}

const normalizeView = (view: DocumentViewState): DocumentViewState => {
  const renderedAnchor = normalizeRenderedAnchor(view.renderedAnchor)
  const sourceAnchor = normalizeSourceAnchor(view.sourceAnchor)
  return {
    contentSha256: view.contentSha256,
    sourceSelection: view.sourceSelection ?? null,
    muyaSelection: view.muyaSelection ?? null,
    sourceScrollTopPx: Number.isFinite(view.sourceScrollTopPx) ? Math.max(0, view.sourceScrollTopPx) : 0,
    renderedScrollTopPx: Number.isFinite(view.renderedScrollTopPx) ? Math.max(0, view.renderedScrollTopPx) : 0,
    collapsedOutlineKeys: [...view.collapsedOutlineKeys],
    ...(renderedAnchor ? { renderedAnchor } : {}),
    ...(sourceAnchor ? { sourceAnchor } : {})
  }
}

const load = (): Entry[] => {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(POSITIONS_KEY) ?? '[]')
    return Array.isArray(parsed) ? parsed.filter(isEntry) : []
  } catch {
    return []
  }
}

const save = (entries: Entry[]): void => {
  try {
    localStorage.setItem(POSITIONS_KEY, JSON.stringify(entries.slice(-POSITIONS_LIMIT)))
  } catch (error) {
    // A full or unavailable store only costs the convenience of reopening in place.
    console.warn('Reading position was not saved', error)
  }
}

export const recallPosition = (pathname: string): DocumentViewState | null => {
  const entry = load().find(([path]) => path === pathname)
  return entry ? normalizeView(entry[1]) : null
}

/** Newest last; a document read from the top again is forgotten. */
export const rememberPosition = (pathname: string, view: DocumentViewState): void => {
  const entries = load().filter(([path]) => path !== pathname)
  // A selected image carries its Markdown; the history holds positions, never document text.
  const muyaSelection =
    view.muyaSelection && 'raw' in view.muyaSelection ? null : view.muyaSelection
  if (view.renderedScrollTopPx > 0 || view.sourceScrollTopPx > 0)
    entries.push([pathname, normalizeView({ ...view, muyaSelection })])
  save(entries)
}

export const forgetPositions = (): void => localStorage.removeItem(POSITIONS_KEY)
