import type { RouteRecordRaw } from 'vue-router'
import App from '@/pages/app.vue'
import Preference from '@/pages/preference.vue'
import CategoryPage from '@/prefComponents/categoryPage.vue'
import Keybindings from '@/prefComponents/keybindings/index.vue'
import { preferenceCategories } from '@/prefComponents/categories'

const legacyRedirects: Record<string, string> = {
  files: '/preference/editor?sub=files',
  markdown: '/preference/editor?sub=markdown',
  images: '/preference/editor?sub=tools',
  theme: '/preference/appearance',
  spellchecker: '/preference/editor?sub=editing'
}

const parseSettingsPage = (type: string | null | undefined): string => {
  const category = type?.split('/')[1]
  if (category && legacyRedirects[category]) return legacyRedirects[category]
  return `/preference/${preferenceCategories.find((item) => item.id === category)?.id ?? 'general'}`
}

const routes = (type: string | null | undefined): RouteRecordRaw[] => [
  {
    path: '/',
    redirect: type === 'editor' ? '/editor' : parseSettingsPage(type)
  },
  { path: '/editor', component: App },
  {
    path: '/preference',
    component: Preference,
    children: [
      { path: '', redirect: '/preference/general' },
      ...Object.entries(legacyRedirects).map(([legacyPath, target]) => ({
        path: legacyPath,
        redirect: target
      })),
      ...preferenceCategories.map((category) => ({
        path: category.id,
        name: category.id,
        component: category.id === 'keybindings' ? Keybindings : CategoryPage,
        props: { category: category.id }
      }))
    ]
  }
]

export default routes
