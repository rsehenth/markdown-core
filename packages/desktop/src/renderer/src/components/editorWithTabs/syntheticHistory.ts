// Save tracking uses content IDs because engine undo depth is reused for divergent edits.
// Each distinct document gets a fresh ID; revisiting saved content restores its saved ID.
// The store consumes a single-entry history containing that ID, separately from engine undo.

// Ignore trailing newlines: save normalizes them and engine round-trips may change them
// without an edit, which would otherwise prevent undo-to-saved from reading as clean.
const contentEnd = (content: string): number => {
  let end = content.length
  while (end > 0) {
    const code = content.charCodeAt(end - 1)
    if (code !== 10 && code !== 13) break
    end--
  }
  return end
}

// Use compact 64-bit content keys instead of retaining every document snapshot.
// The wider hash reduces collisions that could incorrectly mark divergent content clean.
// FNV-1a 64 over UTF-16 code units, in four 16-bit limbs: a BigInt per character
// made each keystroke allocate hundreds of thousands of objects on large files.
// The prime 0x100000001b3 is 0x1b3 at limb 0 plus 0x100 at limb 2.
export const hashContent = (content: string): bigint => {
  const end = contentEnd(content)
  let h0 = 0x2325
  let h1 = 0x8422
  let h2 = 0x9ce4
  let h3 = 0xcbf2
  for (let i = 0; i < end; i++) {
    h0 ^= content.charCodeAt(i)
    const t0 = h0 * 0x1b3
    const t1 = h1 * 0x1b3 + (t0 >>> 16)
    const t2 = h2 * 0x1b3 + h0 * 0x100 + (t1 >>> 16)
    const t3 = h3 * 0x1b3 + h1 * 0x100 + (t2 >>> 16)
    h0 = t0 & 0xffff
    h1 = t1 & 0xffff
    h2 = t2 & 0xffff
    h3 = t3 & 0xffff
  }
  return (BigInt(h3 * 0x10000 + h2) << 32n) | BigInt(h1 * 0x10000 + h0)
}

export interface IFileHistoryLike {
  stack: Array<{ id: number | string; [key: string]: unknown }>
  index: number
  lastEditIndex: number
  lastInitIndex: number
}

// Per-tab content IDs; reset baseline to ID 0 after setContent clears engine history.
export class SyntheticHistory {
  private counter = 0
  private readonly idByContent = new Map<bigint, number>()

  constructor(baselineContent: string = '') {
    this.idByContent.set(hashContent(baselineContent), 0)
  }

  // Revisiting content reuses its original ID, including after undo or redo.
  idFor(content: string): number {
    const key = hashContent(content)
    let id = this.idByContent.get(key)
    if (id === undefined) {
      id = ++this.counter
      this.idByContent.set(key, id)
    }
    return id
  }

  // Only stack[lastEditIndex].id is read for save tracking; other fields preserve its contract.
  build(content: string): IFileHistoryLike {
    return {
      stack: [{ id: this.idFor(content) }],
      index: 0,
      lastEditIndex: 0,
      lastInitIndex: -1
    }
  }
}
