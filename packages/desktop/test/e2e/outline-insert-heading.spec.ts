import { expect, test } from '@playwright/test'
import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import { expectClipboardUntouched, fenceClipboard } from './clipboardFence'
import { clickMenuById, launchElectron } from './helpers'

// Set HEADING_SHOTS to a directory to keep screenshots of the run.
const shots = process.env.HEADING_SHOTS

const BODY = '# Draft\n\nalpha beta\n\n- one\n- two\n\ntail\n'

test('the index button inserts H1-H6 without touching surrounding content', async() => {
  test.setTimeout(240_000)
  const demo = fs.mkdtempSync(path.join(os.tmpdir(), 'mc-heading-'))
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mc-heading-profile-'))
  const write = (name: string, content: string): string => {
    const file = path.join(demo, name)
    fs.writeFileSync(file, content)
    return file
  }
  const draft = write('Draft.md', BODY)
  const notes = write('notes.txt', 'plain\n')

  const { app, page } = await launchElectron([draft, notes], {
    userDataDir,
    preferences: { language: 'pt', theme: 'light', followSystemTheme: false },
    suppressErrorDialog: true
  })
  await fenceClipboard(app, page)

  const add = page.locator('[data-action="insert-heading"]')
  const item = (level: number) => page.locator(`.el-dropdown-menu__item[data-level="${level}"]:visible`)
  const outline = page.locator('.side-bar-toc')
  const paragraph = (text: string) => page.locator('.editor-component p.mu-paragraph').filter({ hasText: text })
  const settle = () => page.waitForTimeout(1100)
  const shot = async(name: string) => {
    if (shots) await page.screenshot({ path: path.join(shots, `${name}.png`) })
  }
  // Retried: a real mouse resting over the window can cancel the hover delay.
  const expectTooltip = async(text: string) => {
    await expect(async() => {
      await page.mouse.move(600, 400)
      await page.locator('.insert-heading').hover()
      await expect(page.locator('.mt-icon-tooltip').filter({ hasText: text })).toBeVisible({ timeout: 2000 })
    }).toPass()
  }
  const insert = async(level: number) => {
    await add.click()
    await item(level).click()
    await settle()
  }
  const type = async(text: string) => {
    await page.keyboard.type(text)
    await settle()
  }
  const saved = async(expected: string) => {
    await expect.poll(async() => {
      await clickMenuById(app, 'fileSaveMenuItem')
      await page.waitForTimeout(200)
      return fs.readFileSync(draft, 'utf8')
    }).toBe(expected)
  }

  await expect(add).toHaveAccessibleName('Inserir título')
  await expect(page.locator('.editor-component h1')).toBeVisible()
  await expectTooltip('Inserir título')

  // Caret inside a paragraph: the heading goes below it, the paragraph stays.
  await paragraph('alpha beta').click()
  await add.click()
  for (const level of [1, 2, 3, 4, 5, 6]) {
    await expect(item(level)).toHaveText(level === 1 ? 'Título H1' : `Subtítulo H${level}`)
  }
  await shot('1-menu-light')
  await item(2).click()
  await settle()
  await type('Novo')
  const withH2 = BODY.replace('alpha beta\n', 'alpha beta\n\n## Novo\n')
  await saved(withH2)
  await expect(outline).toContainText('Novo')

  // One undo for the typing, one for the heading; redo restores both.
  for (let i = 0; i < 2; i++) await clickMenuById(app, 'undoMenuItem')
  await saved(BODY)
  await expect(outline).not.toContainText('Novo')
  for (let i = 0; i < 2; i++) await clickMenuById(app, 'redoMenuItem')
  await saved(withH2)

  // Caret in a list: the heading lands after the whole list, not inside it.
  await page.locator('.editor-component li p').filter({ hasText: 'one' }).click()
  await insert(3)
  await type('Depois')
  const withH3 = withH2.replace('- two\n', '- two\n\n### Depois\n')
  await saved(withH3)

  // An empty paragraph becomes the heading itself.
  await paragraph('tail').click()
  await page.keyboard.press('End')
  await page.keyboard.press('Enter')
  await insert(1)
  await type('Fim')
  const withH1 = `${withH3}\n# Fim\n`
  await saved(withH1)

  // Keyboard only: open with Enter, move with the arrows, choose with Enter.
  await paragraph('tail').click()
  await settle()
  await add.focus()
  // The menu takes focus: arrows move to H3, Enter chooses it. Wait for each step.
  // activeElement, not toBeFocused: the owner may be using another window.
  const focusedLevel = () => page.evaluate(() => document.activeElement?.getAttribute('data-level'))
  await page.keyboard.press('Enter')
  for (const level of ['1', '2', '3']) {
    if (level !== '1') await page.keyboard.press('ArrowDown')
    await expect.poll(focusedLevel).toBe(level)
  }
  await page.keyboard.press('Enter')
  await settle()
  await type('Teclado')
  const byKeyboard = await (async() => {
    await clickMenuById(app, 'fileSaveMenuItem')
    await page.waitForTimeout(400)
    return fs.readFileSync(draft, 'utf8')
  })()
  expect(byKeyboard).toBe(withH1.replace('tail\n', 'tail\n\n### Teclado\n'))

  // Source mode writes the same Markdown after the current block.
  await page.locator('[data-mode="source"]').click()
  await expect(page.locator('.source-code .CodeMirror')).toBeVisible()
  await page.locator('.source-code .CodeMirror-line').filter({ hasText: 'alpha beta' }).click()
  await insert(4)
  await type('Fonte')
  const inSource = byKeyboard.replace('alpha beta\n', 'alpha beta\n\n#### Fonte\n')
  await saved(inSource)
  await shot('2-source-mode')
  await page.locator('[data-mode="edit"]').click()
  await expect(outline).toContainText('Fonte')

  await page.evaluate(() => window.electron.ipcRenderer.send('mt::set-user-preference', { theme: 'dark' }))
  await page.waitForTimeout(800)
  await add.click()
  await shot('3-menu-dark')
  await page.keyboard.press('Escape')

  await page.locator('[data-mode="read"]').click()
  await expect(add).toBeDisabled()
  await expect(add).toHaveAccessibleName('Não é possível inserir títulos no modo Leitura')
  await expectTooltip('modo Leitura')
  await shot('4-reading-disabled')

  await page.locator('.editor-tabs li[data-id]').filter({ hasText: 'notes.txt' }).click()
  // Plain text has no Markdown headings: the whole index, button included, is hidden.
  await expect(add).toBeHidden()

  await expectClipboardUntouched(app, page)
  await app.close()
})
