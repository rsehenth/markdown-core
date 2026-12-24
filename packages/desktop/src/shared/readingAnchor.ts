import type {
  ReadingAnchor,
  RenderedAnchorHeading,
  RenderedReadingAnchor,
  SourceReadingAnchor
} from './types/files'

const nonnegativeInteger = (value: unknown): value is number =>
  Number.isInteger(value) && (value as number) >= 0
const finiteNonnegative = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0
const relativeOffset = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= -100 && value <= 100

const heading = (value: unknown): RenderedAnchorHeading | null | undefined => {
  if (value === null) return null
  if (typeof value !== 'object' || value === null) return undefined
  const entry = value as Partial<RenderedAnchorHeading>
  if (
    !nonnegativeInteger(entry.index) ||
    !Number.isInteger(entry.level) ||
    (entry.level as number) < 1 ||
    (entry.level as number) > 6 ||
    !nonnegativeInteger(entry.textHash) ||
    !nonnegativeInteger(entry.textLength) ||
    !nonnegativeInteger(entry.occurrence)
  )
    return undefined
  return {
    index: entry.index,
    level: entry.level as number,
    textHash: entry.textHash,
    textLength: entry.textLength,
    occurrence: entry.occurrence
  }
}

export const isRenderedReadingAnchor = (value: unknown): value is RenderedReadingAnchor => {
  if (typeof value !== 'object' || value === null) return false
  const entry = value as Partial<RenderedReadingAnchor>
  return (
    entry.kind === 'rendered' &&
    heading(entry.heading) !== undefined &&
    typeof entry.blockTag === 'string' &&
    entry.blockTag.length > 0 &&
    entry.blockTag.length <= 40 &&
    nonnegativeInteger(entry.blockTextHash) &&
    nonnegativeInteger(entry.blockTextLength) &&
    nonnegativeInteger(entry.blockOffset) &&
    relativeOffset(entry.relativeOffset) &&
    finiteNonnegative(entry.scrollTopPx)
  )
}

export const isSourceReadingAnchor = (value: unknown): value is SourceReadingAnchor => {
  if (typeof value !== 'object' || value === null) return false
  const entry = value as Partial<SourceReadingAnchor>
  return (
    entry.kind === 'source' &&
    nonnegativeInteger(entry.line) &&
    relativeOffset(entry.relativeOffset) &&
    finiteNonnegative(entry.scrollTopPx)
  )
}

export const isReadingAnchor = (value: unknown): value is ReadingAnchor =>
  isRenderedReadingAnchor(value) || isSourceReadingAnchor(value)

/** Clean copy of a stored rendered anchor, ignoring extra or invalid properties. */
export const normalizeRenderedAnchor = (value: unknown): RenderedReadingAnchor | null => {
  if (!isRenderedReadingAnchor(value)) return null
  const headingValue = heading(value.heading)
  return {
    kind: 'rendered',
    heading: headingValue ?? null,
    blockTag: value.blockTag,
    blockTextHash: value.blockTextHash,
    blockTextLength: value.blockTextLength,
    blockOffset: value.blockOffset,
    relativeOffset: value.relativeOffset,
    scrollTopPx: value.scrollTopPx
  }
}

/** Clean copy of a stored source anchor, ignoring extra or invalid properties. */
export const normalizeSourceAnchor = (value: unknown): SourceReadingAnchor | null => {
  if (!isSourceReadingAnchor(value)) return null
  return {
    kind: 'source',
    line: value.line,
    relativeOffset: value.relativeOffset,
    scrollTopPx: value.scrollTopPx
  }
}

export const normalizeReadingAnchor = (value: unknown): ReadingAnchor | null =>
  normalizeRenderedAnchor(value) ?? normalizeSourceAnchor(value)
