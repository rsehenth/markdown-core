import { describe, expect, it } from 'vitest'
import {
  analyzeLog,
  filterLog,
  findLevel,
  findTimestamp,
  LOG_LEVELS,
  type LogAnalysis,
  type LogLevel
} from '@/util/logAnalysis'

const levelOf = (line: string): LogLevel | null => {
  const found = findLevel(line)
  return found ? LOG_LEVELS[found.level - 1]! : null
}
const id = (level: LogLevel): number => LOG_LEVELS.indexOf(level) + 1
const analyze = async(text: string): Promise<LogAnalysis> => (await analyzeLog(text))!

const SAMPLE = [
  '2026-03-01 10:00:00.120 INFO  service started', // 0
  '2026-03-01 10:00:01 [main] DEBUG cache warm', // 1
  '2026-03-01 10:00:02 ERROR request failed', // 2
  'java.lang.IllegalStateException: boom', // 3
  '    at com.example.App.run(App.java:10)', // 4
  'Caused by: java.io.IOException: disk', // 5
  '', // 6
  '    ... 3 more', // 7
  '2026-03-01 10:00:03 WARNING disk almost full', // 8
  '2026-03-01 10:00:04 heartbeat', // 9
  'FAIL checkout_test', // 10
  '', // 11
  'Plain closing prose that mentions an error and a warning.' // 12
].join('\n')

describe('log classification', () => {
  it('recognizes every level in common log layouts', () => {
    expect(
      [
        'TRACE entering',
        '[DEBUG] value=1',
        '10:00:00 INFO ready',
        'SUCCESS deploy',
        'PASS login_test',
        '2026-03-01T10:00:00Z WARN slow',
        '01/03/2026 10:00:00 WARNING slow',
        '2026-03-01 10:00:00,123 - app.db - ERROR - lost connection',
        'FAIL logout_test',
        'fatal: not a git repository',
        'CRITICAL temperature'
      ].map(levelOf)
    ).toEqual([
      'TRACE', 'DEBUG', 'INFO', 'SUCCESS', 'PASS', 'WARN', 'WARN', 'ERROR', 'FAIL', 'FATAL', 'CRITICAL'
    ])
  })

  it('does not classify words inside ordinary sentences', () => {
    for (const line of [
      'The error handling was reviewed.',
      'error handling is described below',
      'We expect this to PASS tomorrow',
      'Information about warnings',
      'Debugging the failure took a day',
      'Failed: 0',
      'ValueError raised by the parser'
    ]) expect(levelOf(line), line).toBeNull()
  })

  it('marks timestamps as written without interpreting them', () => {
    const line = '  [2026-03-01T10:00:00.5-03:00] INFO x'
    const span = findTimestamp(line)!
    expect(line.slice(span.start, span.end)).toBe('[2026-03-01T10:00:00.5-03:00]')
    expect(findTimestamp('Mar  1 10:00:00 host sshd[1]: ok')).not.toBeNull()
    expect(findTimestamp('released on 2026-03-01')).toBeNull()
  })
})

describe('pipe, key=value and JSON layouts', () => {
  const marked = (line: string): string | null => {
    const found = findLevel(line)
    return found ? line.slice(found.start, found.end) : null
  }
  const expectNone = (lines: string[]): void => {
    for (const line of lines) expect(levelOf(line), line).toBeNull()
  }

  it('reads a level delimited by pipes in a log record', () => {
    const loguru = '2026-03-01 10:00:00.123 | ERROR    | app.db:run:12 - lost'
    expect([
      loguru,
      '2026-03-01T10:00:00Z | warning | slow',
      '2026-03-01 10:00:00 | api | 4312 | CRITICAL | stop',
      '10:00:00 | INFO | ready',
      '| ERROR | connection lost'
    ].map(levelOf)).toEqual(['ERROR', 'WARN', 'CRITICAL', 'INFO', 'ERROR'])
    expect(marked(loguru)).toBe('ERROR')
  })

  it('leaves tables and prose with pipes alone', () => {
    expectNone([
      '| ERROR | 3 |',
      '| Status | Count |',
      '| api | PASS |',
      '| error | what it means',
      'Use | ERROR | to mark failures',
      '2026-03-01 the report lists | ERROR | as a column',
      '| Value of ERROR | kept'
    ])
  })

  it('reads level and severity fields of a key=value record', () => {
    expect([
      'level=error msg="disk full"',
      'time=2026-03-01T10:00:00Z level=warn msg="slow"',
      '2026-03-01 10:00:00 level=info user=7',
      '2026-03-01 10:00:00 level=error connection refused',
      'ts=1 severity="CRITICAL" component=db'
    ].map(levelOf)).toEqual(['ERROR', 'WARN', 'INFO', 'ERROR', 'CRITICAL'])
    expect(marked('severity="FATAL" msg=x')).toBe('FATAL')
  })

  it('does not treat settings or sentences as key=value records', () => {
    expectNone([
      'level=debug',
      'log_level=error path=/var/log',
      'Set level=error in the config to hide warnings',
      'level=error and severity=high mean different things',
      '2026-03-01 the config has level=error set',
      'msg="level=error" user=1',
      'level=verbose user=1'
    ])
  })

  it('reads the level or severity of a JSON line, never its message', () => {
    expect([
      '{"level":"error","message":"boom"}',
      '{"severity":"WARNING","message":"x"}',
      '{"time":"2026-03-01T10:00:00Z","Level":"Info","msg":"ERROR in the name"}',
      '2026-03-01T10:00:00Z {"level":"fatal"}',
      '  {"severity":"EMERGENCY","message":"x"}'
    ].map(levelOf)).toEqual(['ERROR', 'WARN', 'INFO', 'FATAL', 'FATAL'])
    expect(marked('{"message":"the error","level":"error"}')).toBe('error')
    expectNone([
      '{"message":"ERROR: failed"}',
      '{"code":500,"error":"x"}',
      '{"level":3,"msg":"x"}',
      '{"level":"high"}',
      '{"level":"error"',
      '{"context":{"level":"error"}}',
      '  "level": "error",'
    ])
  })

  it('starts a record at a JSON log line but keeps a JSON payload with its error', async() => {
    const data = await analyze([
      '2026-03-01 10:00:00 ERROR request failed',
      '{"code":500,"body":"x"}',
      '{"message":"next request"}',
      '{"level":"error","message":"boom"}',
      '    at Object.run (app.js:1)'
    ].join('\n'))
    expect([...data.head]).toEqual([0, 0, 2, 3, 3])
  })
})

describe('log records and filters', () => {
  it('keeps stack traces and multiline messages with their record', async() => {
    const data = await analyze(SAMPLE)
    expect([...data.head]).toEqual([0, 1, 2, 2, 2, 2, 2, 2, 8, 9, 10, 11, 12])
    const counts = Object.fromEntries(LOG_LEVELS.map((level, i) => [level, data.counts[i]]))
    expect(counts).toMatchObject({ ERROR: 1, WARN: 1, FAIL: 1, INFO: 1, DEBUG: 1, FATAL: 0 })
  })

  it('combines level filters and keeps original line indexes in order', async() => {
    const data = await analyze(SAMPLE)
    expect(filterLog(data, new Set([id('ERROR')]), '').visible).toEqual([2, 3, 4, 5, 6, 7])
    const both = filterLog(data, new Set([id('FAIL'), id('ERROR')]), '')
    expect(both.visible).toEqual([2, 3, 4, 5, 6, 7, 10])
    expect(both.occurrences.map((row) => both.visible[row])).toEqual([2, 10])
  })

  it('searches inside records and combines the search with levels', async() => {
    const data = await analyze(SAMPLE)
    const hit = filterLog(data, new Set(), 'ioexception')
    expect(hit.visible).toEqual([2, 3, 4, 5, 6, 7])
    expect(hit.occurrences.map((row) => hit.visible[row])).toEqual([5])
    expect(filterLog(data, new Set([id('WARN')]), 'ioexception').visible).toEqual([])
    expect(filterLog(data, new Set([id('WARN')]), 'disk').visible).toEqual([8])
  })

  it('restores every line when no filter is set, and leaves the text alone', async() => {
    const data = await analyze(`${SAMPLE}\n`)
    const view = filterLog(data, new Set(), '')
    expect(view.visible).toHaveLength(13)
    expect(view.visible.map((i) => data.lines[i]).join('\n')).toBe(SAMPLE)
    expect(view.occurrences.map((row) => view.visible[row])).toEqual([0, 1, 2, 8, 10])
  })

  it('numbers lines as CodeMirror does for CRLF input', async() => {
    expect((await analyze('a\r\nERROR b\r\n')).lines).toEqual(['a', 'ERROR b'])
  })

  it('classifies 10,000 lines in slices and stops when cancelled', async() => {
    const text = Array.from({ length: 10000 }, (_, i) =>
      `2026-03-01 10:00:00 ${i % 100 ? 'INFO' : 'ERROR'} event ${i}`).join('\n')
    const progress: number[] = []
    const data = (await analyzeLog(text, { slice: 2000, progress: (done) => progress.push(done) }))!
    expect(data.lines).toHaveLength(10000)
    expect(data.counts[id('ERROR') - 1]).toBe(100)
    expect(progress).toEqual([0.2, 0.4, 0.6, 0.8])

    let slices = 0
    const cancelled = await analyzeLog(text, {
      slice: 2000,
      progress: () => slices++,
      cancelled: () => slices >= 1
    })
    expect(cancelled).toBeNull()
    expect(slices).toBe(1)
  })
})
