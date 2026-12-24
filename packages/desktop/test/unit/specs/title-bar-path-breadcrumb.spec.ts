import { describe, expect, it } from 'vitest'
import { pathBreadcrumb } from '@/components/titleBar/pathBreadcrumb'

// #5669 — the custom title bar showed only the filename on Windows because the
// breadcrumb split the native path (`C:\…`) on `/` (pathe's separator).
describe('title bar path breadcrumb (#5669)', () => {
  it('lists every Windows directory from the drive down', () => {
    expect(pathBreadcrumb('E:\\Projects\\Reports\\SystemReport.md', '\\')).toEqual([
      'E:',
      'Projects',
      'Reports'
    ])
  })

  it('keeps a UNC server and share together as the root', () => {
    expect(pathBreadcrumb('\\\\server\\share\\docs\\a.md', '\\')).toEqual([
      '\\\\server\\share',
      'docs'
    ])
  })

  it('starts a POSIX path at "/"', () => {
    expect(pathBreadcrumb('/home/a/b/c/d.md', '/')).toEqual(['/', 'home', 'a', 'b', 'c'])
  })

  it('yields no breadcrumb for the pre-fix mixed case (native path, "/" separator)', () => {
    expect(pathBreadcrumb('C:\\Users\\1\\Desktop\\112.md', '/')).toEqual([])
  })

  it('invents no path for an unsaved document', () => {
    expect(pathBreadcrumb('', '/')).toEqual([])
  })
})
