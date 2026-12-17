import { describe, expect, it } from 'vitest'
import { buildSitePrivacyNotice } from './privacy'

describe('buildSitePrivacyNotice', () => {
  it('explica o login com o Google e dá o contato', () => {
    const text = buildSitePrivacyNotice('Bloco Teste', 'contato@exemplo.com').flatMap((s) => [s.title, ...s.paragraphs]).join(' ')
    expect(text).toContain('Entrar com o Google')
    expect(text).toContain('Bloco Teste')
    expect(text).toContain('contato@exemplo.com')
  })
  it('sem e-mail, manda falar com a direção', () => {
    expect(buildSitePrivacyNotice('Bloco', null).at(-1)?.paragraphs.at(-1)).toContain('direção')
  })
})
