import { expect, test } from '@playwright/test'
import type { ElectronApplication, Page } from 'playwright'
import type CodeMirror from 'codemirror'
import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import { captureClipboard, readClipboardWrites } from './clipboardFence'
import { clickMenuById, expectNoRendererErrors, launchElectron } from './helpers'

// Set STAGE11F_SHOTS to a directory to keep screenshots of the run.
const shots = process.env.STAGE11F_SHOTS
const shot = async(page: Page, name: string): Promise<void> => {
  if (!shots) return
  fs.mkdirSync(shots, { recursive: true })
  await page.screenshot({ path: path.join(shots, `${name}.png`) })
}

const setPreference = (page: Page, preferences: Record<string, unknown>) =>
  page.evaluate(
    (value) => window.electron.ipcRenderer.send('mt::set-user-preference', value),
    preferences
  )

const send = (app: ElectronApplication, channel: string, ...args: unknown[]) =>
  app.evaluate(({ BrowserWindow }, payload) => {
    BrowserWindow.getAllWindows()[0]!.webContents.send(payload.channel, ...payload.args)
  }, { channel, args })

const menuItem = (app: ElectronApplication, id: string) =>
  app.evaluate(({ Menu }, itemId) => {
    const item = Menu.getApplicationMenu()!.getMenuItemById(itemId)!
    return { checked: item.checked, enabled: item.enabled }
  }, id)

const chooseSavePath = (app: ElectronApplication, filePath: string) =>
  app.evaluate(({ dialog }, picked) => {
    const original = dialog.showSaveDialog
    dialog.showSaveDialog = (async() => {
      dialog.showSaveDialog = original
      return { canceled: false, filePath: picked }
    }) as typeof original
  }, filePath)

const view = (page: Page) => page.locator('.log-analysis')
const gutter = (page: Page) => view(page).locator('.CodeMirror-code .CodeMirror-linenumber')
const chip = (page: Page, level: string) => view(page).locator(`[data-level="${level}"]`)
const count = (page: Page) => view(page).locator('.log-count')
const search = (page: Page) => view(page).locator('.log-search')
const action = (page: Page, name: string) => view(page).locator(`[data-action="${name}"]`)
const range = (from: number, to: number): string[] =>
  Array.from({ length: to - from + 1 }, (_, i) => String(from + i))

const command = async(page: Page, name: string): Promise<void> => {
  await action(page, 'log-copy-menu').click()
  await page.locator('.el-dropdown-menu__item:visible').filter({ hasText: name }).click()
}

const LOG = [
  '2026-03-01 09:00:00.101 INFO  orders-api starting (build 1.4.2)',
  '2026-03-01 09:00:00.350 DEBUG loaded 14 routes',
  '2026-03-01 09:00:01.002 ERROR payment gateway timeout order=A-1042',
  'java.net.SocketTimeoutException: Read timed out',
  '    at com.example.gateway.Client.post(Client.java:88)',
  '    at com.example.orders.Checkout.pay(Checkout.java:41)',
  'Caused by: java.io.IOException: connection reset',
  '    ... 4 more',
  '2026-03-01 09:00:02.700 WARNING retrying order=A-1042',
  '2026-03-01 09:00:03.100 PASS  health check',
  '2026-03-01 09:00:04.000 SUCCESS order=A-1042 captured',
  '2026-03-01 09:00:05.500 FATAL disk /var/data is full',
  '2026-03-01 09:00:06.000 TRACE flushing buffers',
  'CRITICAL operator intervention required',
  'FAIL nightly-export: 3 of 120 records rejected',
  '2026-03-01 09:00:07.000 heartbeat without a level'
]

const writeLargeLog = (file: string): void => {
  const levels = ['INFO', 'DEBUG', 'INFO', 'WARN', 'INFO', 'DEBUG', 'INFO', 'INFO', 'INFO', 'ERROR']
  fs.writeFileSync(file, Array.from({ length: 10000 }, (_, i) =>
    `2026-03-01 09:00:00.000 ${levels[i % 10]} request id=${i} handled in ${i % 97} ms`
  ).join('\n') + '\n')
}

test('Log Analysis filters, navigates, copies and exports without touching the document', async() => {
  test.setTimeout(150000)
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mc-11f-'))
  const write = (name: string, content: string): string => {
    const file = path.join(dir, name)
    fs.writeFileSync(file, content)
    return file
  }
  const logText = `\uFEFF${LOG.join('\r\n')}\r\n`
  const log = write('orders.log', logText)
  const notes = write('notes.txt', 'Meeting notes.\nThe error handling still needs a review.\n')
  const report = write(
    'Report.md',
    '# Nightly report\n\nThe build finished.\n\n```log\nERROR disk full\n```\n\nPASS smoke test\n'
  )
  const originals = [log, notes, report].map((file) => fs.readFileSync(file))

  const { app, page } = await launchElectron([log, notes, report], {
    userDataDir: path.join(dir, 'profile'),
    preferences: { language: 'en', theme: 'light', followSystemTheme: false },
    suppressErrorDialog: true
  })
  await app.evaluate(({ BrowserWindow }) => {
    const win = BrowserWindow.getAllWindows()[0]!
    win.unmaximize()
    win.setSize(1280, 800)
  })
  await captureClipboard(app, page)
  const tab = (name: string) => page.locator('.editor-tabs li[data-id]').filter({ hasText: name })

  // Never automatic: a .log opens as ordinary text.
  await tab('orders.log').click()
  await expect(page.locator('.source-code .CodeMirror-code')).toContainText('orders-api starting')
  await expect(view(page)).toHaveCount(0)
  await shot(page, '01-log-as-text')

  await page.locator('[data-action="log-analysis"]').click()
  await expect(count(page)).toHaveText('16 lines')
  await expect(gutter(page)).toHaveText(range(1, 16))
  // Plain text only: no syntax mode colours parts of a message.
  expect(await view(page).locator('.CodeMirror').evaluate((element) =>
    (element as unknown as { CodeMirror: CodeMirror.Editor }).CodeMirror.getMode().name
  )).toBe('null')
  for (const [level, total] of [
    ['FATAL', '1'], ['CRITICAL', '1'], ['ERROR', '1'], ['FAIL', '1'], ['WARN', '1'],
    ['SUCCESS', '1'], ['PASS', '1'], ['INFO', '1'], ['DEBUG', '1'], ['TRACE', '1']
  ] as const) await expect(chip(page, level).locator('.log-level-count')).toHaveText(total)
  await expect(view(page).locator('.cm-log-word.cm-log-error').first()).toHaveText('ERROR')
  await expect(page.locator('.status-bar .mode')).toHaveText('Log Analysis')
  expect((await menuItem(app, 'logAnalysisMenuItem')).checked).toBe(true)
  expect((await menuItem(app, 'sourceCodeModeMenuItem')).enabled).toBe(false)
  expect((await menuItem(app, 'readOnlyModeMenuItem')).checked).toBe(false)
  await shot(page, '02-analysis-full')

  // Level filters keep the real numbers and the whole stack trace.
  await chip(page, 'ERROR').click()
  await expect(chip(page, 'ERROR')).toHaveAttribute('aria-pressed', 'true')
  await expect(gutter(page)).toHaveText(range(3, 8))
  await expect(count(page)).toHaveText('6 of 16 lines')
  await chip(page, 'FATAL').click()
  await expect(gutter(page)).toHaveText([...range(3, 8), '12'])
  await expect(chip(page, 'WARN').locator('.log-level-count')).toHaveText('1')
  await expect(view(page).locator('.log-position')).toHaveText('1 / 2')
  await action(page, 'log-next').click()
  await expect(view(page).locator('.log-position')).toHaveText('2 / 2')
  await expect(view(page).locator('.CodeMirror-activeline')).toContainText('FATAL')
  await action(page, 'log-next').click()
  await expect(view(page).locator('.log-position')).toHaveText('1 / 2')
  await action(page, 'log-previous').click()
  await expect(view(page).locator('.log-position')).toHaveText('2 / 2')
  await shot(page, '03-combined-filters')

  // Copy and export the results; Copy all still means the whole document.
  await command(page, 'Copy filtered results')
  await expect(count(page)).toHaveText('Copied')
  await command(page, 'Copy whole document')
  await expect.poll(async() => (await readClipboardWrites(app)).length).toBe(2)
  const filtered = [...LOG.slice(2, 8), LOG[11]].join('\r\n') + '\r\n'
  expect(await readClipboardWrites(app)).toEqual([filtered, logText.slice(1)])

  const exported = path.join(dir, 'errors.log')
  await chooseSavePath(app, exported)
  await command(page, 'Export filtered results')
  await expect(count(page)).toHaveText('Exported')
  expect(fs.readFileSync(exported, 'utf8')).toBe(`\uFEFF${filtered}`)

  await chooseSavePath(app, log)
  await command(page, 'Export filtered results')
  await expect(page.getByText('Export failed')).toBeVisible()
  expect(fs.readFileSync(log).equals(originals[0]!)).toBe(true)

  // Search, then see the hit in its original context.
  await action(page, 'log-clear').click()
  await expect(gutter(page)).toHaveText(range(1, 16))
  await search(page).fill('ioexception')
  await expect(gutter(page)).toHaveText(range(3, 8))
  await search(page).press('Enter')
  await expect(view(page).locator('.log-current + pre, .log-current ~ pre').first()).toContainText('IOException')
  await expect(view(page).locator('.cm-log-match')).toHaveText('IOException')
  await shot(page, '04-search')
  await action(page, 'log-original-line').click()
  await expect(gutter(page)).toHaveText(range(1, 16))
  await expect(search(page)).toHaveValue('')
  await expect(view(page).locator('.CodeMirror-activeline')).toContainText('Caused by')
  await search(page).fill('nothing-like-this')
  await expect(view(page).locator('.log-empty')).toHaveText('No lines match the filters')

  // Go to Line uses the original numbers, even for a line the filter hides.
  await page.locator('[data-action="go-to-line-status"]').click()
  await page.locator('.go-to-line-bar .line-input').fill('12')
  await page.locator('.go-to-line-bar .line-input').press('Enter')
  await expect(view(page).locator('.CodeMirror-activeline')).toContainText('FATAL')
  await expect(search(page)).toHaveValue('')

  // Menu editing commands cannot reach the document underneath.
  await send(app, 'mt::editor-edit-action', 'find')
  await expect(search(page)).toBeFocused()
  await send(app, 'mt::editor-edit-action', 'undo')
  await send(app, 'mt::editor-format-action', { type: 'strong' })
  await action(page, 'log-collapse').click()
  await expect(view(page).locator('.log-filters')).toBeHidden()
  await shot(page, '05-collapsed')
  await action(page, 'log-collapse').click()

  // A narrow window and Focus reading keep the view usable.
  const resize = (width: number) =>
    app.evaluate(({ BrowserWindow }, size) => BrowserWindow.getAllWindows()[0]!.setSize(size, 800), width)
  await resize(560)
  await page.waitForTimeout(400)
  for (const selector of ['.log-analysis', '.log-filters', '.status-bar']) {
    expect(await page.locator(selector).evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(1)
  }
  await expect(action(page, 'log-close')).toBeInViewport()
  await shot(page, '05b-narrow')
  await resize(1280)
  await page.locator('[data-action="focus-reading"]').click()
  await expect(view(page)).toBeVisible()
  await shot(page, '05c-focus-reading')
  await page.keyboard.press('Escape')
  await expect(page.locator('.status-bar')).toBeVisible()
  await expect(view(page)).toBeVisible()

  // Per tab, and prose stays unclassified.
  await tab('notes.txt').click()
  await expect(view(page)).toHaveCount(0)
  await clickMenuById(app, 'logAnalysisMenuItem')
  await expect(view(page).locator('.log-none')).toHaveText('No log levels recognized')
  await shot(page, '06-prose-text')
  await action(page, 'log-close').click()
  await expect(view(page)).toHaveCount(0)

  // An unsaved edit is analyzed and survives leaving the mode.
  await tab('notes.txt').click()
  await page.locator('.source-code .CodeMirror').evaluate((element) => {
    const cm = (element as unknown as { CodeMirror: CodeMirror.Editor }).CodeMirror
    cm.replaceRange('ERROR unsaved entry\n', { line: 0, ch: 0 })
  })
  await clickMenuById(app, 'logAnalysisMenuItem')
  await expect(chip(page, 'ERROR')).toBeVisible()
  await send(app, 'mt::editor-edit-action', 'undo')
  await clickMenuById(app, 'logAnalysisMenuItem')
  await expect(page.locator('.source-code .CodeMirror-code')).toContainText('ERROR unsaved entry')
  await send(app, 'mt::editor-edit-action', 'undo')
  await expect(page.locator('.source-code .CodeMirror-code')).not.toContainText('ERROR unsaved entry')
  expect((await menuItem(app, 'sourceCodeModeMenuItem')).enabled).toBe(true)

  // Themes keep the level word readable; then a Markdown report, in Portuguese.
  await tab('orders.log').click()
  await expect(view(page)).toBeVisible()
  await chip(page, 'WARN').click()
  await action(page, 'log-clear').click()
  for (const theme of ['dark', 'one-dark']) {
    await setPreference(page, { theme })
    await expect(page.locator('body')).toHaveClass(/mc-ui-dark|dark/)
    await page.waitForTimeout(400)
    await shot(page, `07-theme-${theme}`)
  }
  await setPreference(page, { theme: 'light', language: 'pt' })
  await expect(view(page).locator('.log-title')).toContainText('Análise de log')
  await tab('Report.md').click()
  await expect(page.locator('.editor-component h1')).toContainText('Nightly report')
  await page.locator('.view-options-trigger').click()
  await page.locator('[data-action="log-analysis-menu"]').click()
  await expect(chip(page, 'PASS')).toBeVisible()
  await expect(gutter(page)).toHaveText(range(1, 9))
  await shot(page, '08-markdown-report-pt')
  await action(page, 'log-close').click()
  await expect(page.locator('.editor-component h1')).toContainText('Nightly report')

  for (const [index, file] of [log, notes, report].entries()) {
    expect(fs.readFileSync(file).equals(originals[index]!)).toBe(true)
  }
  await expectNoRendererErrors(app)
  await app.close()
})

test('a 10,000-line log stays virtualized', async() => {
  test.setTimeout(150000)
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mc-11f-large-'))
  const file = path.join(dir, 'large.log')
  writeLargeLog(file)

  const { app, page } = await launchElectron([file], {
    userDataDir: path.join(dir, 'profile'),
    preferences: { language: 'en', theme: 'light', followSystemTheme: false },
    suppressErrorDialog: true
  })
  await expect(page.locator('.source-code .CodeMirror-code')).toContainText('request id=0 ')

  /** Milliseconds from a click until the next painted frame once the view shows `expected`. */
  const timed = (selector: string, expected: string | null): Promise<number> =>
    page.evaluate(({ selector, expected }) => new Promise<number>((resolve) => {
      const start = performance.now()
      document.querySelector<HTMLElement>(selector)!.click()
      const check = (): void => {
        // `null` waits for the view to be gone.
        const shown = document.querySelector('.log-analysis .log-count')?.textContent?.trim() ?? null
        if (shown === expected) requestAnimationFrame(() => resolve(performance.now() - start))
        else requestAnimationFrame(check)
      }
      check()
    }), { selector, expected })

  const samples: Record<string, number[]> = { activate: [], filter: [], restore: [], close: [] }
  for (let run = 0; run < 3; run++) {
    samples.activate!.push(await timed('[data-action="log-analysis"]', '10,000 lines'))
    samples.filter!.push(await timed('[data-level="ERROR"]', '1,000 of 10,000 lines'))
    samples.restore!.push(await timed('[data-level="ERROR"]', '10,000 lines'))
    if (run < 2) {
      samples.close!.push(await timed('[data-action="log-close"]', null))
    }
  }
  const rendered = await view(page).locator('.CodeMirror-code > div').count()
  expect(rendered).toBeLessThan(200)
  const sourceRendered = await page.locator('.source-code .CodeMirror-code > div').count()

  // Scrolling must not classify the document again; it only draws the new rows.
  const worstFrame = (selector: string): Promise<number> =>
    page.locator(selector).evaluate((scroller) => new Promise<number>((resolve) => {
      let worst = 0
      let last = performance.now()
      let step = 0
      const tick = (now: number): void => {
        worst = Math.max(worst, now - last)
        last = now
        if (step++ === 40) return resolve(worst)
        scroller.scrollTop += 2000
        requestAnimationFrame(tick)
      }
      requestAnimationFrame(tick)
    }))
  const frames = await worstFrame('.log-analysis .CodeMirror-scroll')
  await shot(page, '09-large-log')

  const median = (values: number[]): number =>
    Math.round([...values].sort((a, b) => a - b)[Math.floor(values.length / 2)]!)
  // The same file in the existing text view, for comparison.
  await action(page, 'log-close').click()
  await expect(view(page)).toHaveCount(0)
  const sourceFrames = await worstFrame('.source-code .CodeMirror-scroll')

  console.log('PERF', JSON.stringify({
    activate: median(samples.activate!),
    filter: median(samples.filter!),
    restore: median(samples.restore!),
    close: median(samples.close!),
    worstScrollFrame: Math.round(frames),
    sourceWorstScrollFrame: Math.round(sourceFrames),
    analysisRows: rendered,
    sourceRows: sourceRendered
  }))
  await expectNoRendererErrors(app)
  await app.close()
})

test('Log Analysis follows external changes and keeps unsaved edits', async() => {
  test.setTimeout(150000)
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mc-11f-external-'))
  const file = path.join(dir, 'service.log')
  const lines = [
    '2026-03-01 09:00:00 INFO service started',
    '2026-03-01 09:00:01 | ERROR | pipe delimited failure',
    'level=warn msg="key value warning"',
    '{"severity":"FATAL","message":"json failure"}',
    '| ERROR | 3 |'
  ]
  const onDisk = (content: string[]): void => fs.writeFileSync(file, content.join('\n') + '\n')
  onDisk(lines)

  const { app, page } = await launchElectron([file], {
    userDataDir: path.join(dir, 'profile'),
    preferences: { language: 'en', theme: 'light', followSystemTheme: false },
    suppressErrorDialog: true
  })
  await expect(page.locator('.source-code .CodeMirror-code')).toContainText('service started')
  await page.locator('[data-action="log-analysis"]').click()
  await expect(count(page)).toHaveText('5 lines')
  // The table-like row is not a fifth record.
  await expect(view(page).locator('.log-level')).toHaveText(['FATAL1', 'ERROR1', 'WARN1', 'INFO1'])
  await expect(view(page).locator('.cm-log-word')).toHaveText(['INFO', 'ERROR', 'warn', 'FATAL'])
  await shot(page, '11-pipe-keyvalue-json')

  // A saved tab reloads under the view, keeping the filter and the real numbers.
  await chip(page, 'WARN').click()
  await expect(gutter(page)).toHaveText(['3'])
  onDisk([...lines, 'level=warn msg="appended outside"'])
  await expect(count(page)).toHaveText('2 of 6 lines', { timeout: 15000 })
  await expect(gutter(page)).toHaveText(['3', '6'])
  await expect(chip(page, 'WARN')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.status-bar .save-state')).toContainText('Saved')

  // The selected level disappearing leaves its chip, so it can be switched off.
  onDisk(lines.filter((line) => !line.includes('warn')))
  await expect(count(page)).toHaveText('0 of 4 lines', { timeout: 15000 })
  await expect(chip(page, 'WARN').locator('.log-level-count')).toHaveText('0')
  await expect(view(page).locator('.log-empty')).toBeVisible()
  await chip(page, 'WARN').click()
  await expect(gutter(page)).toHaveText(range(1, 4))
  await expect(chip(page, 'WARN')).toHaveCount(0)

  // With unsaved edits the existing conflict prompt decides; nothing is replaced silently.
  await action(page, 'log-close').click()
  await page.locator('.source-code .CodeMirror').evaluate((element) => {
    const cm = (element as unknown as { CodeMirror: CodeMirror.Editor }).CodeMirror
    cm.replaceRange('ERROR unsaved local entry\n', { line: 0, ch: 0 })
  })
  await page.locator('[data-action="log-analysis"]').click()
  await expect(count(page)).toHaveText('5 lines')
  const external = [...lines, 'CRITICAL written by another program']
  onDisk(external)
  const prompt = page.locator('.editor-notifications')
  await expect(prompt).toBeVisible({ timeout: 15000 })
  await expect(view(page).locator('.CodeMirror-code')).toContainText('ERROR unsaved local entry')
  await expect(view(page).locator('.CodeMirror-code')).not.toContainText('another program')
  await shot(page, '12-external-change-conflict')
  await prompt.getByRole('button', { name: 'Close' }).click()
  await expect(prompt).toHaveCount(0)
  await expect(count(page)).toHaveText('5 lines')
  await expect(page.locator('.status-bar .save-state')).toContainText('Unsaved')
  expect(fs.readFileSync(file, 'utf8')).toBe(external.join('\n') + '\n')

  // Accepting a later change is the only thing that replaces the edit.
  const replaced = [...external, 'FAIL second external change']
  onDisk(replaced)
  await expect(prompt).toBeVisible({ timeout: 15000 })
  await prompt.getByRole('button', { name: 'OK' }).click()
  await expect(count(page)).toHaveText('7 lines', { timeout: 15000 })
  await expect(view(page).locator('.CodeMirror-code')).not.toContainText('unsaved local entry')
  await expect(page.locator('.status-bar .save-state')).toContainText('Saved')
  expect(fs.readFileSync(file, 'utf8')).toBe(replaced.join('\n') + '\n')
  await expectNoRendererErrors(app)
  await app.close()
})

test('memory of a 10,000-line log with Log Analysis on and off', async() => {
  test.setTimeout(150000)
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mc-11f-memory-'))
  const file = path.join(dir, 'large.log')
  writeLargeLog(file)

  const { app, page } = await launchElectron([file], {
    userDataDir: path.join(dir, 'profile'),
    preferences: { language: 'en', theme: 'light', followSystemTheme: false },
    suppressErrorDialog: true
  })
  await expect(page.locator('.source-code .CodeMirror-code')).toContainText('request id=0 ')
  const cdp = await page.context().newCDPSession(page)

  /** Settled readings after a forced collection, in MB. */
  const sample = async() => {
    await page.waitForTimeout(3000)
    await cdp.send('HeapProfiler.collectGarbage')
    await page.waitForTimeout(1000)
    const heap = await cdp.send('Runtime.getHeapUsage')
    const processes = await app.evaluate(({ app, BrowserWindow }) => {
      const pid = BrowserWindow.getAllWindows()[0]!.webContents.getOSProcessId()
      const metrics = app.getAppMetrics()
      return {
        renderer: metrics.find((item) => item.pid === pid)!.memory.privateBytes!,
        total: metrics.reduce((sum, item) => sum + (item.memory.privateBytes ?? 0), 0)
      }
    })
    const mb = (value: number): number => Math.round(value * 10) / 10
    return {
      heap: mb(heap.usedSize / 1048576),
      renderer: mb(processes.renderer / 1024),
      total: mb(processes.total / 1024)
    }
  }

  const before = await sample()
  const on: typeof before[] = []
  const off: typeof before[] = []
  for (let run = 0; run < 3; run++) {
    await page.locator('[data-action="log-analysis"]').click()
    await expect(count(page)).toHaveText('10,000 lines')
    on.push(await sample())
    await action(page, 'log-close').click()
    await expect(view(page)).toHaveCount(0)
    off.push(await sample())
  }
  console.log('MEMORY', JSON.stringify({ before, on, off }))
  await app.close()
})
