import { createServer } from 'node:http'
import { mkdir, writeFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { expect, test } from '@playwright/test'
import { expectNoRendererErrors, launchElectron } from './helpers'

const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><rect width="8" height="8"/></svg>'

test('opens a local document and its image without requesting remote resources', async() => {
  const testInfo = test.info()
  const requests: string[] = []
  const server = createServer((request, response) => {
    requests.push(request.url ?? '')
    response.writeHead(200, { 'Content-Type': 'image/svg+xml' }).end(svg)
  })
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', resolve)
  })
  try {
    const address = server.address()
    if (!address || typeof address === 'string') throw new Error('Missing test server port')
    const url = `http://127.0.0.1:${address.port}`
    const directory = testInfo.outputPath('documents')
    const document = testInfo.outputPath('documents', 'offline.md')
    await mkdir(directory, { recursive: true })
    await writeFile(testInfo.outputPath('documents', 'local.svg'), svg)
    await writeFile(testInfo.outputPath('outside.svg'), svg)
    await writeFile(document, [
      '# Offline fixture',
      '',
      '![Local](local.svg)',
      '![Outside](../outside.svg)',
      `![Remote](${url}/remote.svg)`,
      '',
      '```plantuml',
      '@startuml',
      'A -> B',
      '@enduml',
      '```'
    ].join('\n'))

    const { app, page } = await launchElectron([document], {
      userDataDir: testInfo.outputPath('profile'),
      preferences: { plantumlServer: url },
      suppressErrorDialog: true
    })
    try {
      await expect(page.getByRole('textbox').getByText('Offline fixture', { exact: true })).toBeVisible()
      await expect.poll(async() => page.locator('img').evaluateAll(images =>
        images.some(image => image instanceof HTMLImageElement &&
          new URL(image.src).pathname.endsWith('/local.svg') && image.naturalWidth === 8)
      )).toBe(true)
      const outside = pathToFileURL(testInfo.outputPath('outside.svg')).href
      expect(await page.evaluate(sources =>
        Promise.all(sources.map(src => new Promise<boolean>(resolve => {
          const image = new Image()
          image.onload = () => resolve(true)
          image.onerror = () => resolve(false)
          image.src = src
        }))), [outside, `${url}/blocked.svg`])).toEqual([false, false])
      expect(requests).toEqual([])
      await page.evaluate(() => window.electron.ipcRenderer.invoke(
        'mt::preferences::update', { plantumlOnlineEnabled: true }
      ))
      await expect.poll(() => requests).toEqual([expect.stringMatching(/^\/svg\/[A-Za-z0-9_-]+$/)])
      await expectNoRendererErrors(app)
    } finally {
      await app.close()
    }
  } finally {
    await new Promise<void>(resolve => server.close(() => resolve()))
  }
})
