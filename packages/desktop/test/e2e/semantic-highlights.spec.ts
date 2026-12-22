import { expect, test } from '@playwright/test'
import type { Page } from 'playwright'
import { readFileSync } from 'node:fs'
import {
  clickMenuById,
  enterSourceMode,
  exitSourceMode,
  launchWithMarkdown,
  sendIpcToRenderer,
  toggleReadingMode
} from './helpers'

const REPORT = readFileSync('test/e2e/data/technical-report.md', 'utf8').replace(/\r\n/g, '\n')

const EXPECTED = {
  success: ['PASS', 'APROVADO', 'PASS', 'Concluído', 'PASS', 'SUCCESS', 'OK'],
  warning: ['WARN', 'AVISO', 'WARN'],
  error: ['FAIL', 'Falhou', 'FAIL', 'ERROR', 'ERROR', 'error', 'ERRO'],
  info: ['Info', 'INFO', 'INFO', 'DEBUG']
}
const NOTHING = { success: [], warning: [], error: [], info: [] }

// Painted ranges in document order, read from the browser's own registry.
const painted = (page: Page) =>
  page.evaluate(() => {
    const read = (kind: string): string[] =>
      [...(CSS.highlights.get(`mu-semantic-${kind}`) ?? [])]
        .map((source) => {
          const range = document.createRange()
          range.setStart(source.startContainer, source.startOffset)
          range.setEnd(source.endContainer, source.endOffset)
          return range
        })
        .sort((a, b) => a.compareBoundaryPoints(Range.START_TO_START, b))
        .map((range) => range.toString())
    return {
      success: read('success'),
      warning: read('warning'),
      error: read('error'),
      info: read('info')
    }
  })

// Blocks are painted as they enter the viewport, so scroll through the report in steps.
const readToEnd = (page: Page): Promise<void> =>
  page.evaluate(async() => {
    const blocks = document.querySelectorAll('.editor-component .mu-container > *')
    for (const block of [...blocks, blocks[0]]) {
      block.scrollIntoView({ block: 'center' })
      for (let frame = 0; frame < 2; frame++) await new Promise(requestAnimationFrame)
    }
  })

const statusColor = (page: Page) =>
  page.evaluate(
    () =>
      getComputedStyle(
        document.querySelector('.mu-table-cell-content') as Element,
        '::highlight(mu-semantic-error)'
      ).color
  )

test('a technical report is highlighted only while reading and never altered', async() => {
  const { app, page, filePath } = await launchWithMarkdown(REPORT, { preferences: { language: 'en' } })
  const keywords = page.locator('.editor-component span.token.keyword')
  try {
    await readToEnd(page)
    await expect(keywords.first()).toBeAttached({ timeout: 15000 })
    expect(await painted(page)).toEqual(NOTHING)

    await toggleReadingMode(page)
    await readToEnd(page)
    await expect.poll(() => painted(page)).toEqual(EXPECTED)
    await expect(keywords.first()).toBeAttached()

    await clickMenuById(app, 'light')
    await expect.poll(() => statusColor(page)).toContain('oklch(0.4 ')
    await clickMenuById(app, 'dracula')
    await expect.poll(() => statusColor(page)).toContain('oklch(0.88 ')
    expect(await painted(page)).toEqual(EXPECTED)

    // Copying the document yields the same Markdown with and without colours.
    // The event carries its own DataTransfer, so the system clipboard is never used.
    const copyAll = async(): Promise<{ text: string; html: string }> => {
      await page.locator('.editor-component').focus()
      await page.keyboard.press('ControlOrMeta+a')
      const copied = await page.evaluate(() => {
        const clipboardData = new DataTransfer()
        document
          .querySelector('.editor-component')
          ?.dispatchEvent(
            new ClipboardEvent('copy', { clipboardData, bubbles: true, cancelable: true })
          )
        return { text: clipboardData.getData('text/plain'), html: clipboardData.getData('text/html') }
      })
      expect(copied.text).toContain('APROVADO')
      return copied
    }
    const highlighted = await copyAll()
    // Turn it off where a user would: the settings search must lead to the control.
    const opened = app.waitForEvent('window')
    await page.evaluate(() => window.electron.ipcRenderer.send('mt::open-setting-window'))
    const settings = await opened
    await settings.locator('.pref-sidebar input').fill('semanticHighlighting')
    await settings.locator('.pref-autocomplete').getByText(/Highlight status words/).click()
    const toggle = settings.locator('#setting-semanticHighlighting .el-switch')
    await toggle.click()
    await expect.poll(() => painted(page)).toEqual(NOTHING)
    expect(await copyAll()).toEqual(highlighted)
    await toggle.click()
    await readToEnd(page)
    await expect.poll(() => painted(page)).toEqual(EXPECTED)
    // Later IPC helpers address the first window, which must be the editor again.
    const closed = settings.waitForEvent('close')
    await (await app.browserWindow(settings)).evaluate((window) => window.close())
    await closed

    await sendIpcToRenderer(app, 'mt::new-untitled-tab', true, '- WARN: other document\n')
    await expect(page.locator('.editor-component')).toContainText('other document')
    expect(await painted(page)).toEqual(NOTHING)
    await sendIpcToRenderer(app, 'mt::switch-tab-by-index', 0)
    await readToEnd(page)
    await expect.poll(() => painted(page)).toEqual(EXPECTED)

    await toggleReadingMode(page)
    expect(await painted(page)).toEqual(NOTHING)
    await enterSourceMode(page, app)
    await exitSourceMode(page, app)
    await toggleReadingMode(page)
    await readToEnd(page)
    await expect.poll(() => painted(page)).toEqual(EXPECTED)

    await expect(page.locator('.tabs-container li.unsaved')).toHaveCount(1)
    expect(readFileSync(filePath, 'utf8')).toBe(REPORT)
  } finally {
    await app.close()
  }
})
