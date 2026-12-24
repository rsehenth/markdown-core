/**
 * Personal bookmarks, stored per document in this profile's local storage.
 * Never touches document files; the document text is not stored, only anchor hashes.
 */
import type { ReadingAnchor } from '@shared/types/files'
import { normalizeReadingAnchor } from '@shared/readingAnchor'

export const BOOKMARKS_KEY = 'markdownCore.bookmarks'
// Bounded growth: newest documents and newest bookmarks per document are kept.
export const BOOKMARKS_DOCUMENT_LIMIT = 200
export const BOOKMARKS_PER_DOCUMENT_LIMIT = 50
export const BOOKMARK_NAME_LIMIT = 120

export interface Bookmark {
  id: string
  name: string
  anchor: ReadingAnchor
  createdAt: number
}

interface BookmarkRecord {
  updatedAt: number
  bookmarks: Bookmark[]
}

type Entry = [string, BookmarkRecord]

let sequence = 0
const nextId = (): string => {
  sequence += 1
  return `${Date.now().toString(36)}-${sequence.toString(36)}`
}

/** Saved files are keyed by path; untitled buffers by their session document id. */
export const bookmarkDocumentKey = (
  document: { id?: string; pathname?: string } | null | undefined
): string => {
  if (!document) return ''
  if (document.pathname) return document.pathname
  return document.id ? `untitled:${document.id}` : ''
}

const cleanName = (value: string): string =>
  value.replace(/\s+/g, ' ').trim().slice(0, BOOKMARK_NAME_LIMIT)

const isBookmark = (value: unknown): value is Bookmark => {
  if (typeof value !== 'object' || value === null) return false
  const entry = value as Partial<Bookmark>
  return (
    typeof entry.id === 'string' &&
    entry.id.length > 0 &&
    entry.id.length <= 80 &&
    typeof entry.name === 'string' &&
    cleanName(entry.name).length > 0 &&
    typeof entry.createdAt === 'number' &&
    Number.isFinite(entry.createdAt) &&
    normalizeReadingAnchor(entry.anchor) !== null
  )
}

const normalizeBookmarks = (value: unknown): Bookmark[] => {
  if (!Array.isArray(value)) return []
  const bookmarks: Bookmark[] = []
  for (const raw of value) {
    if (!isBookmark(raw)) continue
    const anchor = normalizeReadingAnchor(raw.anchor)
    if (!anchor) continue
    bookmarks.push({
      id: raw.id,
      name: cleanName(raw.name),
      anchor,
      createdAt: raw.createdAt
    })
  }
  return bookmarks.slice(-BOOKMARKS_PER_DOCUMENT_LIMIT)
}

const isRecord = (value: unknown): value is BookmarkRecord =>
  typeof value === 'object' &&
  value !== null &&
  Array.isArray((value as Partial<BookmarkRecord>).bookmarks)

const loadEntries = (): Entry[] => {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(BOOKMARKS_KEY) ?? '[]')
    if (!Array.isArray(parsed)) return []
    const entries: Entry[] = []
    for (const raw of parsed) {
      if (!Array.isArray(raw) || typeof raw[0] !== 'string') continue
      const record = raw[1]
      if (!isRecord(record)) continue
      const bookmarks = normalizeBookmarks(record.bookmarks)
      if (!bookmarks.length) continue
      const updatedAt =
        typeof record.updatedAt === 'number' && Number.isFinite(record.updatedAt)
          ? record.updatedAt
          : Math.max(...bookmarks.map((bookmark) => bookmark.createdAt))
      entries.push([raw[0], { updatedAt, bookmarks }])
    }
    return entries
      .sort((left, right) => left[1].updatedAt - right[1].updatedAt)
      .slice(-BOOKMARKS_DOCUMENT_LIMIT)
  } catch (error) {
    console.warn('Bookmarks could not be read', error)
    return []
  }
}

const saveEntries = (entries: Entry[]): void => {
  try {
    const bounded = entries
      .filter(([, record]) => record.bookmarks.length > 0)
      .sort((left, right) => left[1].updatedAt - right[1].updatedAt)
      .slice(-BOOKMARKS_DOCUMENT_LIMIT)
    localStorage.setItem(BOOKMARKS_KEY, JSON.stringify(bounded))
  } catch (error) {
    console.warn('Bookmarks could not be saved', error)
  }
}

const nextUpdatedAt = (entries: Entry[]): number =>
  Math.max(Date.now(), ...entries.map(([, record]) => record.updatedAt + 1))

export const listBookmarks = (documentKey: string): Bookmark[] => {
  const record = loadEntries().find(([key]) => key === documentKey)?.[1]
  return record ? record.bookmarks.map((bookmark) => ({ ...bookmark })) : []
}

export interface AddBookmarkInput {
  name: string
  anchor: ReadingAnchor
  createdAt?: number
  id?: string
}

export const addBookmark = (documentKey: string, input: AddBookmarkInput): Bookmark | null => {
  const anchor = normalizeReadingAnchor(input.anchor)
  const name = cleanName(input.name)
  if (!documentKey || !anchor || !name) return null
  const createdAt =
    typeof input.createdAt === 'number' && Number.isFinite(input.createdAt)
      ? input.createdAt
      : Date.now()
  const bookmark: Bookmark = {
    id: input.id && input.id.length <= 80 ? input.id : nextId(),
    name,
    anchor,
    createdAt
  }
  const entries = loadEntries()
  const existing = entries.find(([key]) => key === documentKey)?.[1]
  const remaining = entries.filter(([key]) => key !== documentKey)
  const bookmarks = [...(existing?.bookmarks ?? []), bookmark].slice(-BOOKMARKS_PER_DOCUMENT_LIMIT)
  remaining.push([documentKey, { updatedAt: nextUpdatedAt(entries), bookmarks }])
  saveEntries(remaining)
  return bookmark
}

export const renameBookmark = (documentKey: string, id: string, name: string): boolean => {
  const cleaned = cleanName(name)
  if (!cleaned) return false
  const entries = loadEntries()
  const entry = entries.find(([key]) => key === documentKey)
  const bookmark = entry?.[1].bookmarks.find((item) => item.id === id)
  if (!entry || !bookmark) return false
  bookmark.name = cleaned
  entry[1].updatedAt = nextUpdatedAt(entries)
  saveEntries(entries)
  return true
}

export const removeBookmark = (documentKey: string, id: string): boolean => {
  const entries = loadEntries()
  const entry = entries.find(([key]) => key === documentKey)
  if (!entry) return false
  const bookmarks = entry[1].bookmarks.filter((item) => item.id !== id)
  if (bookmarks.length === entry[1].bookmarks.length) return false
  const updated = { updatedAt: nextUpdatedAt(entries), bookmarks }
  const remaining = entries.filter(([key]) => key !== documentKey)
  if (bookmarks.length) remaining.push([documentKey, updated])
  saveEntries(remaining)
  return true
}

/** Move a document's bookmarks after a rename or Save As. */
export const relocateBookmarks = (oldKey: string, newKey: string): void => {
  if (!oldKey || !newKey || oldKey === newKey) return
  const entries = loadEntries()
  const oldEntry = entries.find(([key]) => key === oldKey)
  if (!oldEntry) return
  const remaining = entries.filter(([key]) => key !== oldKey && key !== newKey)
  const existing = entries.find(([key]) => key === newKey)
  const merged = new Map<string, Bookmark>()
  for (const bookmark of [...(existing?.[1].bookmarks ?? []), ...oldEntry[1].bookmarks]) {
    merged.set(bookmark.id, bookmark)
  }
  const bookmarks = [...merged.values()].slice(-BOOKMARKS_PER_DOCUMENT_LIMIT)
  if (bookmarks.length) {
    remaining.push([
      newKey,
      { updatedAt: nextUpdatedAt(entries), bookmarks }
    ])
  }
  saveEntries(remaining)
}

export const forgetBookmarks = (): void => localStorage.removeItem(BOOKMARKS_KEY)
