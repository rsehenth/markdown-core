import { handleRendererMessage } from './trusted'
import { loadTranslations, getSupportedLanguages, isLanguageSupported } from 'common/i18n'

export const registerI18nHandlers = (): void => {
  handleRendererMessage('mt::i18n::load', (_e, language: string) => loadTranslations(language))
  handleRendererMessage('mt::i18n::supported', () => getSupportedLanguages())
  handleRendererMessage('mt::i18n::is-supported', (_e, language: string) => isLanguageSupported(language))
}
