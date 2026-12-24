/** Bounded in-memory navigation history for the current window. */
import type { ReadingAnchor } from '@shared/types/files'

export const NAVIGATION_HISTORY_LIMIT = 60

export interface NavigationEntry {
  tabId: string
  anchor: ReadingAnchor
  kind: string
  label?: string
  at: number
}

export const sameNavigationEntry = (left: NavigationEntry, right: NavigationEntry): boolean =>
  left.tabId === right.tabId && JSON.stringify(left.anchor) === JSON.stringify(right.anchor)

export class NavigationHistory {
  private _back: NavigationEntry[] = []
  private _forward: NavigationEntry[] = []

  constructor(private readonly _limit = NAVIGATION_HISTORY_LIMIT) {}

  get backDepth(): number {
    return this._back.length
  }

  get forwardDepth(): number {
    return this._forward.length
  }

  get backEntries(): readonly NavigationEntry[] {
    return this._back
  }

  get forwardEntries(): readonly NavigationEntry[] {
    return this._forward
  }

  /** Record a new navigation origin and discard the forward branch. */
  record(entry: NavigationEntry): void {
    const last = this._back[this._back.length - 1]
    if (!last || !sameNavigationEntry(last, entry)) {
      this._back.push(entry)
      if (this._back.length > this._limit) this._back.splice(0, this._back.length - this._limit)
    }
    this._forward = []
  }

  back(current: NavigationEntry | null): NavigationEntry | null {
    const target = this._back.pop()
    if (!target) return null
    if (current) {
      this._forward.push(current)
      if (this._forward.length > this._limit)
        this._forward.splice(0, this._forward.length - this._limit)
    }
    return target
  }

  forward(current: NavigationEntry | null): NavigationEntry | null {
    const target = this._forward.pop()
    if (!target) return null
    if (current) {
      this._back.push(current)
      if (this._back.length > this._limit) this._back.splice(0, this._back.length - this._limit)
    }
    return target
  }

  prune(tabIds: ReadonlySet<string>): void {
    this._back = this._back.filter((entry) => tabIds.has(entry.tabId))
    this._forward = this._forward.filter((entry) => tabIds.has(entry.tabId))
  }

  clear(): void {
    this._back = []
    this._forward = []
  }
}
