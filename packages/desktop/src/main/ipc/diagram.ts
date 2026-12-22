import { handleRendererMessage } from './trusted'
import { net } from 'electron'
import log from 'electron-log'
import type { PlantumlFetchResult } from '@shared/types/ipc'
import { buildPlantumlUrl, type PlantumlFormat } from './plantumlUrl'
import { fetchPlantumlImage } from './plantumlFetch'

// These handlers are registered before preferences exist, so the server the
// fetch is allowed to reach is wired in once they do.
let configuredServer: (() => string) | null = null

export const setPlantumlServerSource = (source: () => string): void => {
  configuredServer = source
}

export const isConfiguredPlantumlImage = (url: string): boolean => {
  const server = configuredServer?.()
  if (!server) return false
  const match = /^(.*)\/(svg|png)\/([A-Za-z0-9_-]+)$/.exec(url)
  if (!match) return false
  return buildPlantumlUrl(match[1], match[3], match[2] as PlantumlFormat, server) === url
}

export const registerDiagramHandlers = (): void => {
  handleRendererMessage(
    'mt::diagram::fetch-plantuml',
    async(
      _e,
      server: string,
      encoded: string,
      format: PlantumlFormat
    ): Promise<PlantumlFetchResult> => {
      if (!configuredServer) return { ok: false, error: 'Invalid PlantUML request' }

      const url = buildPlantumlUrl(server, encoded, format, configuredServer())
      if (!url) return { ok: false, error: 'Invalid PlantUML request' }

      try {
        return await fetchPlantumlImage(url, net.fetch)
      } catch {
        log.warn('PlantUML image request failed')
        return { ok: false, error: 'PlantUML image request failed' }
      }
    }
  )
}
