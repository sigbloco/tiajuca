import { useEffect } from 'react'
import { cacheBrand, type BrandInfo } from './brand'
import { cacheTheme, varsForArea } from './theme'
import { applyThemeVars, type ThemeArea, type ThemeJson } from './themeModel'

/**
 * Aplica as cores de uma área (site ou loja) enquanto a página está aberta e restaura as cores gerais ao sair.
 * Com `org`, guarda também nome, logo e cores no aparelho: na próxima abertura deste endereço a tela de carregando já sai com elas.
 */
export function useAreaTheme(theme: ThemeJson | null | undefined, area: ThemeArea, org?: BrandInfo | null) {
  const key = JSON.stringify(theme ?? null)
  useEffect(() => {
    if (!theme) return
    return applyThemeVars(varsForArea(theme, area))
  }, [key, area])
  const brandKey = org ? JSON.stringify([org.name, org.short_name ?? null, org.logo_path, org.theme]) : ''
  useEffect(() => {
    if (!org) return
    cacheBrand(org)
    cacheTheme(org.theme)
  }, [brandKey])
}
