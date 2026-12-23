import { app, shell, type BrowserWindow, type MenuItemConstructorOptions } from 'electron'
import * as actions from '../actions/help'
import { checkUpdates } from '../actions/marktext'
import { GITHUB_REPO_URL } from '../../config'
import { t } from '../../i18n'
import { supportsUpdates, updateTarget } from '../../updates/config'

export default function(): MenuItemConstructorOptions {
  const submenu: MenuItemConstructorOptions[] = [
    {
      label: t('menu.help.welcome'),
      click(_menuItem, browserWindow) {
        actions.showWelcomeGuide(browserWindow as BrowserWindow | undefined)
      }
    },
    {
      label: t('menu.help.markdownReference'),
      click() {
        shell.openExternal(
          'https://marktext.me/docs/markdown-syntax'
        )
      }
    },
    {
      label: t('menu.help.changelog'),
      click() {
        shell.openExternal(`${GITHUB_REPO_URL}/releases`)
      }
    },
    {
      type: 'separator'
    },
    {
      label: t('menu.help.askQuestion'),
      click() {
        shell.openExternal(`${GITHUB_REPO_URL}/discussions`)
      }
    },
    {
      label: t('menu.help.reportBug'),
      click() {
        shell.openExternal(`${GITHUB_REPO_URL}/issues`)
      }
    },
    {
      label: t('menu.help.viewSource'),
      click() {
        shell.openExternal(GITHUB_REPO_URL)
      }
    },
    {
      type: 'separator'
    },
    {
      label: t('menu.help.license'),
      click() {
        shell.openExternal(`${GITHUB_REPO_URL}/blob/main/LICENSE`)
      }
    }
  ]

  const helpMenu: MenuItemConstructorOptions = {
    label: t('menu.help.help'),
    role: 'help',
    submenu
  }

  if (supportsUpdates(updateTarget(), app.getVersion())) {
    submenu.push(
      {
        type: 'separator'
      },
      {
        label: t('menu.help.checkUpdates'),
        click: checkUpdates
      }
    )
  }

  if (process.platform !== 'darwin') {
    submenu.push(
      {
        type: 'separator'
      },
      {
        label: t('menu.help.about'),
        click(_menuItem, browserWindow) {
          actions.showAboutDialog(browserWindow as BrowserWindow | undefined)
        }
      }
    )
  }
  return helpMenu
}
