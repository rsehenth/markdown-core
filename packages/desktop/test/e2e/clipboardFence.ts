import { expect } from '@playwright/test'
import type { ElectronApplication, Page } from 'playwright'

// The owner's clipboard is off limits: every entry point is replaced by a counter.
export const fenceClipboard = async(app: ElectronApplication, page: Page): Promise<void> => {
  await app.evaluate(({ clipboard }) => {
    const state = globalThis as unknown as { clipboardCalls: number }
    state.clipboardCalls = 0
    const target = clipboard as unknown as Record<string, unknown>
    for (const name of [
      'read', 'readText', 'readHTML', 'readRTF', 'readImage', 'readBuffer', 'readBookmark',
      'write', 'writeText', 'writeHTML', 'writeRTF', 'writeImage', 'writeBuffer', 'writeBookmark',
      'clear'
    ]) {
      target[name] = () => {
        state.clipboardCalls++
        return ''
      }
    }
  })
  await page.evaluate(() => {
    const state = window as unknown as { clipboardCalls: number }
    state.clipboardCalls = 0
    for (const name of ['read', 'readText', 'write', 'writeText'] as const) {
      Object.defineProperty(navigator.clipboard, name, {
        value: async() => {
          state.clipboardCalls++
          return ''
        }
      })
    }
  })
}

export const expectClipboardUntouched = async(
  app: ElectronApplication,
  page: Page
): Promise<void> => {
  expect(await app.evaluate(() => (globalThis as unknown as { clipboardCalls: number }).clipboardCalls)).toBe(0)
  expect(await page.evaluate(() => (window as unknown as { clipboardCalls: number }).clipboardCalls)).toBe(0)
}

// Same fence, recording writeText payloads in main memory so a test can inspect a copy without touching the OS clipboard.
export const captureClipboard = async(app: ElectronApplication, page: Page): Promise<void> => {
  await app.evaluate(({ clipboard }) => {
    const state = globalThis as unknown as { clipboardCalls: number; clipboardWrites: string[] }
    state.clipboardCalls = 0
    state.clipboardWrites = []
    const target = clipboard as unknown as Record<string, unknown>
    for (const name of [
      'read', 'readText', 'readHTML', 'readRTF', 'readImage', 'readBuffer', 'readBookmark',
      'write', 'writeText', 'writeHTML', 'writeRTF', 'writeImage', 'writeBuffer', 'writeBookmark',
      'clear'
    ]) {
      target[name] = (...args: unknown[]) => {
        state.clipboardCalls++
        if (name === 'writeText' && typeof args[0] === 'string') state.clipboardWrites.push(args[0])
        return ''
      }
    }
  })
  await page.evaluate(() => {
    const state = window as unknown as { clipboardCalls: number; clipboardWrites: string[] }
    state.clipboardCalls = 0
    state.clipboardWrites = []
    for (const name of ['read', 'readText', 'write', 'writeText'] as const) {
      Object.defineProperty(navigator.clipboard, name, {
        configurable: true,
        value: async(...args: unknown[]) => {
          state.clipboardCalls++
          if (name === 'writeText' && typeof args[0] === 'string') state.clipboardWrites.push(args[0])
          return ''
        }
      })
    }
  })
}

export const readClipboardWrites = async(app: ElectronApplication): Promise<string[]> =>
  app.evaluate(() => (globalThis as unknown as { clipboardWrites?: string[] }).clipboardWrites ?? [])
