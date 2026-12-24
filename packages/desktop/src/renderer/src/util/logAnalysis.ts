/**
 * Read-only analysis of a log or report. Nothing here changes the document:
 * it only says which level each line belongs to and which lines a filter keeps.
 */
import { findStatuses, mayContainStatus } from '@muyajs/core/utils/semanticStatus'

/** Most severe first. `WARNING` counts as `WARN`. */
export const LOG_LEVELS = [
  'FATAL', 'CRITICAL', 'ERROR', 'FAIL', 'WARN', 'SUCCESS', 'PASS', 'INFO', 'DEBUG', 'TRACE'
] as const
export type LogLevel = (typeof LOG_LEVELS)[number]

/** Words the shared classifier accepts, grouped under the level they are counted as. */
const WORDS: Record<LogLevel, string> = {
  FATAL: 'FATAL',
  CRITICAL: 'CRITICAL|CRÍTICO|CRÍTICA|CRITICO|CRITICA',
  ERROR: 'ERROR|ERR|SEVERE|ERRO',
  FAIL: 'FAIL|FAILED|FAILURE|FALHA|FALHOU|REPROVADO|REPROVADA',
  WARN: 'WARN|WARNING|CAUTION|SKIP|SKIPPED|PENDING|AVISO|ALERTA|ATENÇÃO|ATENCAO|IGNORADO|IGNORADA|PENDENTE',
  SUCCESS: 'SUCCESS|SUCCEEDED|SUCCESSFUL|OK|DONE|COMPLETED|SUCESSO|CONCLUÍDO|CONCLUÍDA|CONCLUIDO|CONCLUIDA',
  PASS: 'PASS|PASSED|PASSOU|APROVADO|APROVADA',
  INFO: 'INFO|NOTICE|INFORMAÇÃO|INFORMACAO',
  DEBUG: 'DEBUG',
  TRACE: 'TRACE'
}
const LEVEL_BY_WORD = new Map(
  LOG_LEVELS.flatMap((level, index) =>
    WORDS[level].split('|').map((word): [string, number] => [word, index + 1])
  )
)

const TIME = '\\d{2}:\\d{2}(?::\\d{2}(?:[.,]\\d+)?)?(?:Z|[+-]\\d{2}:?\\d{2})?'
const DATE = '(?:\\d{4}[-/]\\d{2}[-/]\\d{2}|\\d{2}[/.]\\d{2}[/.]\\d{4})'
const MONTH = '(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)'
/** Matched as written: no date or time zone is ever parsed or inferred. */
const TIMESTAMP = new RegExp(
  `^\\s*\\[?(?:${DATE}(?:[T ]${TIME})?|${MONTH} [ \\d]?\\d ${TIME}|${TIME})\\]?`
)
/** Unindented lines that still belong to the record above them. */
const TRACE_LINE = /^(?:\s|at |Caused by:|Suppressed:|Traceback\b|During handling |The above exception|\.\.\. |goroutine |panic:|[\w.$]*(?:Error|Exception)\b)/

export interface LogSpan {
  start: number
  end: number
}

export const findTimestamp = (line: string): LogSpan | null => {
  const match = TIMESTAMP.exec(line)
  return match ? { start: match[0].length - match[0].trimStart().length, end: match[0].length } : null
}

type LevelSpan = LogSpan & { level: number }

/** A `level` or `severity` value. The last three only ever appear in such fields. */
const fieldLevel = (value: string): number | undefined =>
  LEVEL_BY_WORD.get(value.toUpperCase()) ??
  (/^(?:panic|emergency|alert)$/i.test(value) ? LOG_LEVELS.indexOf('FATAL') + 1 : undefined)

const LEVEL_KEY = /^(?:level|severity)$/i

/** A JSON object written on one line, optionally after a timestamp. */
const parseJsonLine = (line: string): Record<string, unknown> | null => {
  if (!line.includes('{')) return null
  const body = line.slice(findTimestamp(line)?.end ?? 0).trim()
  if (!body.startsWith('{') || !body.endsWith('}')) return null
  try {
    return JSON.parse(body) as Record<string, unknown>
  } catch {
    return null
  }
}

/** Only top-level fields count; the message is never read for a level. */
const findJsonLevel = (line: string, record: Record<string, unknown>): LevelSpan | null => {
  for (const [key, value] of Object.entries(record)) {
    if (!LEVEL_KEY.test(key) || typeof value !== 'string') continue
    const level = fieldLevel(value)
    if (!level) continue
    const at = line.indexOf(`"${value}"`, line.indexOf(`"${key}"`) + key.length + 2)
    return at < 0 ? { start: 0, end: 0, level } : { start: at + 1, end: at + 1 + value.length, level }
  }
  return null
}

const PAIR = /(?<!\S)([A-Za-z_][\w.-]*)=("(?:[^"\\]|\\.)*"|\S*)/g

/**
 * `level=error`. Settings and sentences also contain that, so the line has to be a
 * record: nothing but pairs, or a timestamp with the field first or among others.
 */
const findPairLevel = (line: string): LevelSpan | null => {
  if (!/(?:level|severity)=/i.test(line)) return null
  const time = findTimestamp(line)
  const from = time?.end ?? 0
  const rest = line.slice(from)
  const pairs = [...rest.matchAll(PAIR)]
  const pair = pairs.find((match) => LEVEL_KEY.test(match[1]!))
  if (!pair) return null
  const value = pair[2]!.replace(/^"|"$/g, '')
  const level = fieldLevel(value)
  if (!level) return null
  const record = time
    ? pairs.length > 1 || !rest.slice(0, pair.index).trim()
    : pairs.length > 1 && !rest.replace(PAIR, '').trim()
  if (!record) return null
  const start = from + pair.index + pair[0].indexOf(value, pair[1]!.length + 1)
  return { start, end: start + value.length, level }
}

/**
 * `| ERROR |`. After a timestamp it may be one of the first fields. Without one,
 * only an upper-case opening field, on a line that is not a table row.
 */
const findPipeLevel = (line: string): LevelSpan | null => {
  if (!line.includes('|')) return null
  const time = findTimestamp(line)
  const from = time?.end ?? 0
  const fields = line.slice(from).split('|')
  const before = fields[0]!
  if (time ? !/^\s*[[\]\w.:-]{0,60}\s*$/.test(before) : before.trim() || line.trimEnd().endsWith('|')) {
    return null
  }
  let offset = from + before.length + 1
  // A level field is closed by another pipe.
  for (let i = 1; i < Math.min(fields.length - 1, time ? 4 : 2); i++) {
    const field = fields[i]!
    const word = field.trim()
    const level = LEVEL_BY_WORD.get(word.toUpperCase())
    if (level && (time || word === word.toUpperCase())) {
      const start = offset + field.indexOf(word)
      return { start, end: start + word.length, level }
    }
    offset += field.length + 1
  }
  return null
}

/** A level opening the line, by the same positional rules as semantic highlighting. */
const findLeadingLevel = (line: string): LevelSpan | null => {
  if (!mayContainStatus(line)) return null
  const status = findStatuses(line, 'log', 1)[0]
  if (!status) return null
  const word = line.slice(status.start, status.end).toUpperCase()
  const level = LEVEL_BY_WORD.get(word) ?? LOG_LEVELS.indexOf(status.kind === 'error' ? 'ERROR' : status.kind === 'warning' ? 'WARN' : status.kind === 'success' ? 'SUCCESS' : 'INFO') + 1
  return { start: status.start, end: status.end, level }
}

/** The level a log record declares; a word elsewhere in the line is not one. */
export const findLevel = (line: string, json = parseJsonLine(line)): LevelSpan | null =>
  json
    ? findJsonLevel(line, json)
    : findLeadingLevel(line) ?? findPairLevel(line) ?? findPipeLevel(line)

/** A JSON log line starts its own record even without a level; other JSON may be a payload. */
const isJsonRecord = (json: Record<string, unknown> | null): boolean =>
  !!json && Object.keys(json).some((key) => /^(?:level|severity|message|msg)$/i.test(key))

/** Splits exactly as CodeMirror does, so line numbers agree with Source mode. */
export const splitLines = (text: string): string[] => {
  const lines = text.split(/\r\n?|\n/)
  // A final newline ends the last line rather than starting another one.
  if (lines.length > 1 && lines[lines.length - 1] === '') lines.pop()
  return lines
}

export interface LogAnalysis {
  lines: string[]
  /** For each line, the index of the line that starts its record. */
  head: Int32Array
  /** For a record's first line, its level as `LOG_LEVELS` index + 1; otherwise 0. */
  level: Uint8Array
  /** Records per level, in `LOG_LEVELS` order, over the whole document. */
  counts: number[]
}

export interface AnalyzeOptions {
  cancelled?: () => boolean
  progress?: (done: number) => void
  /** Lines handled before yielding to the interface. */
  slice?: number
}

/** Classifies the document in slices. Resolves to `null` when cancelled. */
export const analyzeLog = async(
  text: string,
  { cancelled, progress, slice = 5000 }: AnalyzeOptions = {}
): Promise<LogAnalysis | null> => {
  const lines = splitLines(text)
  const head = new Int32Array(lines.length)
  const level = new Uint8Array(lines.length)
  const counts = LOG_LEVELS.map(() => 0)
  // The record that continuation lines can still join, and blank lines waiting to see.
  let open = -1
  let timestamped = false
  let blanks: number[] = []

  for (let i = 0; i < lines.length; i++) {
    if (i && i % slice === 0) {
      progress?.(i / lines.length)
      await new Promise((resolve) => setTimeout(resolve))
      if (cancelled?.()) return null
    }
    const line = lines[i]!
    head[i] = i
    if (!line.trim()) {
      if (open >= 0) blanks.push(i)
      continue
    }
    const json = parseJsonLine(line)
    const found = findLevel(line, json)
    const stamped = !!findTimestamp(line)
    if (found || stamped || isJsonRecord(json)) {
      open = i
      timestamped = stamped
      blanks = []
      if (found) {
        level[i] = found.level
        counts[found.level - 1]!++
      }
      continue
    }
    // After a blank line only an evident trace continues the message.
    if (open >= 0 && (TRACE_LINE.test(line) || (timestamped && !blanks.length))) {
      for (const blank of blanks) head[blank] = open
      head[i] = open
    } else {
      open = -1
    }
    blanks = []
  }
  return cancelled?.() ? null : { lines, head, level, counts }
}

export interface LogView {
  /** Original line indexes that stay visible, in document order. */
  visible: number[]
  /** Positions within `visible` that occurrence navigation steps through. */
  occurrences: number[]
}

/** Keeps whole records: a match or a level keeps its continuation lines with it. */
export const filterLog = (
  { lines, head, level }: LogAnalysis,
  levels: ReadonlySet<number>,
  query: string
): LogView => {
  const needle = query.toLowerCase()
  const matching = needle ? lines.map((line) => line.toLowerCase().includes(needle)) : null
  const matchedRecords = new Set<number>()
  matching?.forEach((match, i) => {
    if (match) matchedRecords.add(head[i]!)
  })

  const visible: number[] = []
  const occurrences: number[] = []
  for (let i = 0; i < lines.length; i++) {
    const record = head[i]!
    if (levels.size && !levels.has(level[record]!)) continue
    if (matching && !matchedRecords.has(record)) continue
    if (matching ? matching[i] : level[i]) occurrences.push(visible.length)
    visible.push(i)
  }
  return { visible, occurrences }
}
