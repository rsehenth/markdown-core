import { describe, expect, it } from 'vitest'
import { headingInsertion } from '@/util/headingInsertion'

const at = (markdown: string, cursor: number) => headingInsertion(markdown.split('\n'), cursor)

describe('headingInsertion', () => {
  it('uses an empty line in place', () => {
    expect(at('a\n\n\nb', 1)).toEqual({ line: 1, blank: true })
  })

  it('goes after the whole block at the cursor', () => {
    expect(at('| a |\n|---|\n| 1 |\n\ntail', 0)).toEqual({ line: 2, blank: false })
    expect(at('- one\n- two', 0)).toEqual({ line: 1, blank: false })
  })

  it('never lands inside fenced code or front matter', () => {
    expect(at('```sh\nls\n\n```\ntail\n\nend', 2)).toEqual({ line: 4, blank: false })
    expect(at('---\ntitle: x\n\ndraft: true\n---\n\nbody', 1)).toEqual({ line: 4, blank: false })
  })
})
