import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { FILE_ASSOCIATION_EXTENSIONS } from '../../../src/common/filesystem/fileFormats'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const script = readFileSync(
  path.resolve(__dirname, '../../../build/windows/installer.nsh'),
  'utf8'
)
const builderConfig = readFileSync(
  path.resolve(__dirname, '../../../electron-builder.yml'),
  'utf8'
)

const macroBody = (name: string): string => {
  const start = script.indexOf(`!macro ${name}`)
  expect(start, `the ${name} macro is missing`).toBeGreaterThan(-1)
  const end = script.indexOf('!macroend', start)
  expect(end, `the ${name} macro is not terminated`).toBeGreaterThan(start)
  return script.slice(start, end)
}

const customInit = macroBody('customInit')
const customInstall = macroBody('customInstall')
const customUnInstall = macroBody('customUnInstall')

describe('Windows file associations (build/windows/installer.nsh)', () => {
  it('defines unique Markdown Core ProgIds for markdown, plain text and config', () => {
    expect(script).toMatch(/!define\s+MT_PROGID_MD\s+"MarkdownCore\.Document"/)
    expect(script).toMatch(/!define\s+MT_PROGID_TEXT\s+"MarkdownCore\.PlainText"/)
    expect(script).toMatch(/!define\s+MT_PROGID_CONFIG\s+"MarkdownCore\.Config"/)
  })

  it('defaults to .md selected and all ten other extensions unselected', () => {
    expect(customInit).toContain('StrCpy $SelMd "1"')
    for (const varName of [
      'SelMarkdown', 'SelMdown', 'SelMkd', 'SelMkdn',
      'SelTxt', 'SelText', 'SelLog', 'SelIni', 'SelCfg', 'SelConf'
    ]) {
      expect(customInit, `${varName} should default to unselected`).toContain(`StrCpy $${varName} "0"`)
    }
  })

  it('includes an nsDialogs page with Select All, Deselect All and all 11 extensions', () => {
    expect(script).toContain('Page custom FileAssocPage FileAssocPageLeave')
    expect(script).toContain('Select All')
    expect(script).toContain('Deselect All')
    for (const ext of FILE_ASSOCIATION_EXTENSIONS) {
      expect(script, `.${ext} missing from installer`).toContain(`".${ext}"`)
    }
  })

  it('never writes to UserChoice and registers via OpenWithProgids and Capabilities', () => {
    expect(script).not.toMatch(/WriteReg[^\n]*UserChoice/i)
    expect(script).not.toMatch(/DeleteReg[^\n]*UserChoice/i)
    expect(script).toContain('OpenWithProgids')
    expect(script).toContain('RegisteredApplications')
    expect(script).toContain('Capabilities')
  })

  it('quotes the executable path in every open command it writes', () => {
    const commands = script.match(/shell\\open\\command[\s\S]*?MarkdownCore\.exe"\s+"%1"/g) ?? []
    expect(commands.length, 'expected open commands in ProgId macro and Applications key').toBe(2)
    for (const command of commands) {
      expect(command).toContain('"$INSTDIR\\MarkdownCore.exe" "%1"')
    }
  })

  it('keeps registrations when the uninstaller runs as part of an update', () => {
    const guardStart = customUnInstall.search(/\$\{ifNot\}\s+\$\{isUpdated\}/)
    expect(guardStart).toBeGreaterThan(-1)
    const guarded = customUnInstall.slice(guardStart)
    const guardEnd = guarded.search(/\$\{endIf\}/i)
    expect(guardEnd).toBeGreaterThan(-1)
    const guardedBody = guarded.slice(0, guardEnd)
    for (const ext of FILE_ASSOCIATION_EXTENSIONS) {
      expect(guardedBody, `.${ext} is unregistered outside the guard`).toContain(`".${ext}"`)
    }
    expect(guardedBody).toContain('MT_PROGID_MD')
    expect(guardedBody).toContain('MT_PROGID_TEXT')
    expect(guardedBody).toContain('MT_PROGID_CONFIG')
  })

  it('does not delete extension keys wholesale on uninstall', () => {
    for (const ext of FILE_ASSOCIATION_EXTENSIONS) {
      expect(customUnInstall, `.${ext} is deleted wholesale`).not.toMatch(
        new RegExp(`DeleteRegKey[^\\n]*Classes\\\\\\.${ext}"`)
      )
    }
  })

  it('does not leave top-level fileAssociations forcing Windows registrations in electron-builder.yml', () => {
    expect(builderConfig).not.toMatch(/^fileAssociations:/m)
  })

  it('writes a new installation id as the last step of every install and update', () => {
    // After the label both paths reach, so a failed or partial install records nothing.
    const tail = customInstall.slice(customInstall.indexOf('mtAssociationNotify:'))
    const id = tail.slice(tail.indexOf("'ole32::CoCreateGuid(g .r1)'"))
    expect(id).toContain('FileWrite $0 "$1"')
    expect(id).not.toMatch(/WriteReg|mtRegisterHandler|isUpdated/)
    expect(customInstall.match(/markdown-core-nsis/g)).toHaveLength(1)
  })

  it('records the exact installer extension selection for first-run preference sync', () => {
    expect(customInstall).toContain('"ConfiguredExtensions" "$ConfiguredExts"')
    expect(customUnInstall).toContain('DeleteRegKey SHELL_CONTEXT "${MT_CAPABILITIES_KEY}"')
  })
})
