import { describe, expect, it } from 'vitest'
import { EMPTY_SETTINGS, creditFeeErrors, fromSettings, missingSetup, parseCreditFees, parsePercent, toSettings, toWaDigits, validateSettings, type SettingsForm } from './settings'

const ok: SettingsForm = {
  pix: true, pixKey: 'pix@bloco.com', pixBeneficiary: 'Rafael', pixCity: 'Rio de Janeiro', infinitepay: false, handle: '', siteUrl: '',
  whatsapp: '(21) 99069-8483', email: 'loja@bloco.com', directors: [{ name: 'Rafael', phone: '(21) 99613-4845' }], mailFromName: 'Bloco', mailFromEmail: 'loja@bloco.com', defaultDiscount: '10',
  introText: '', featuredTitle: 'Destaques', reservationDays: '2', retentionYears: '5',
  creditFees: ['4,2', '6,09', '', '', '', '', '', '', '', '', '', ''],
}

describe('taxa do cartão', () => {
  it('lê de 1x até a última casa preenchida', () => {
    expect(parseCreditFees(['4,2', '6.09', '', ''])).toEqual([4.2, 6.09])
    expect(toSettings(ok).credit_fees_pct).toEqual([4.2, 6.09])
  })
  it('recusa vazio, buraco no meio e valor fora de 0 a 49,99', () => {
    expect(creditFeeErrors(['', ''])).toHaveLength(1)
    expect(creditFeeErrors(['4,2', '', '7'])).toHaveLength(1)
    expect(creditFeeErrors(['50'])).toHaveLength(1)
    expect(creditFeeErrors(['abc'])).toHaveLength(1)
    expect(creditFeeErrors(['0'])).toEqual([])
  })
  it('o formulário mostra as 12 casas, com as que não existem vazias', () => {
    const f = fromSettings({ ...EMPTY_SETTINGS, credit_fees_pct: [4.2, 6.09] })
    expect(f.creditFees).toHaveLength(12)
    expect(f.creditFees.slice(0, 3)).toEqual(['4,2', '6,09', ''])
  })
})

describe('telefones', () => {
  it('converte para o formato do WhatsApp (55 + DDD + número) e rejeita inválidos', () => {
    expect(toWaDigits('(21) 99069-8483')).toBe('5521990698483')
    expect(toWaDigits('5521990698483')).toBe('5521990698483')
    expect(toWaDigits('2133334444')).toBe('552133334444')
    expect(toWaDigits('99069')).toBeNull()
    expect(toWaDigits('')).toBeNull()
  })
})

describe('formulário de pagamentos e contatos', () => {
  it('aceita um formulário completo só com Pix', () => expect(validateSettings(ok)).toEqual([]))
  it('exige ao menos uma forma de pagamento', () => {
    expect(validateSettings({ ...ok, pix: false, infinitepay: false })).toContain('Deixe pelo menos uma forma de pagamento ativa.')
  })
  it('Pix ativo exige chave e favorecido', () => {
    expect(validateSettings({ ...ok, pixKey: '', pixBeneficiary: '' })).toHaveLength(2)
  })
  it('InfinitePay ativa exige InfiniteTag válida e endereço do site', () => {
    expect(validateSettings({ ...ok, infinitepay: true, handle: '', siteUrl: '' })).toHaveLength(2)
    expect(validateSettings({ ...ok, infinitepay: true, handle: 'a b', siteUrl: 'tiajuca.com' })).toHaveLength(2)
    expect(validateSettings({ ...ok, infinitepay: true, handle: '$tiajuca', siteUrl: 'https://tiajuca.com/' })).toEqual([])
  })
  it('exige pelo menos um contato e valida WhatsApp, e-mail e Direção', () => {
    expect(validateSettings({ ...ok, whatsapp: '', email: '' })).toHaveLength(1)
    expect(validateSettings({ ...ok, whatsapp: '123' })).toHaveLength(1)
    expect(validateSettings({ ...ok, email: 'sem-arroba' })).toHaveLength(1)
    expect(validateSettings({ ...ok, directors: [{ name: 'Maira', phone: '12' }] })).toHaveLength(1)
    expect(validateSettings({ ...ok, directors: [{ name: '', phone: '(21) 99613-4845' }] })).toHaveLength(1)
    expect(validateSettings({ ...ok, mailFromEmail: 'x' })).toHaveLength(1)
  })
  it('normaliza ao salvar e é reversível ao carregar', () => {
    const s = toSettings({ ...ok, infinitepay: true, handle: ' $tiajuca ', siteUrl: ' https://tiajuca.com// ' })
    expect(s).toMatchObject({
      payment_methods: ['pix', 'infinitepay'], infinitepay_handle: 'tiajuca', public_site_url: 'https://tiajuca.com',
      contact_whatsapp: '5521990698483', directors: [{ name: 'Rafael', whatsapp: '5521996134845' }],
    })
    expect(fromSettings(s).whatsapp).toBe('(21) 99069-8483')
    expect(fromSettings(s).directors).toEqual([{ name: 'Rafael', phone: '(21) 99613-4845' }])
    expect(toSettings({ ...ok, whatsapp: '', directors: [] }).contact_whatsapp).toBeNull()
  })
})

describe('desconto padrão de integrante', () => {
  it('lê porcentagens com vírgula ou ponto; vazio é zero; lixo é inválido', () => {
    expect(parsePercent('10')).toBe(10)
    expect(parsePercent('12,5')).toBe(12.5)
    expect(parsePercent(' 7.25 ')).toBe(7.25)
    expect(parsePercent('')).toBe(0)
    expect(parsePercent('abc')).toBeNull()
    expect(parsePercent('1,234')).toBeNull()
  })
  it('valida a faixa 0–100 e é salvo/carregado sem perder o valor', () => {
    expect(validateSettings({ ...ok, defaultDiscount: '100' })).toEqual([])
    expect(validateSettings({ ...ok, defaultDiscount: '101' })).toHaveLength(1)
    expect(validateSettings({ ...ok, defaultDiscount: 'x' })).toHaveLength(1)
    expect(toSettings(ok).default_member_discount_pct).toBe(10)
    expect(fromSettings(toSettings({ ...ok, defaultDiscount: '12,5' })).defaultDiscount).toBe('12,5')
  })
})

describe('aparência, textos, reserva e privacidade', () => {
  it('aceita vazio (usa os padrões) e valores válidos', () => {
    expect(validateSettings(ok)).toEqual([])
    expect(validateSettings({ ...ok, introText: 'Bem-vindo!', reservationDays: '3', retentionYears: '10' })).toEqual([])
  })
  it('recusa texto grande e números fora da faixa', () => {
    expect(validateSettings({ ...ok, introText: 'x'.repeat(401) })).toHaveLength(1)
    expect(validateSettings({ ...ok, reservationDays: '0' })).toHaveLength(1)
    expect(validateSettings({ ...ok, reservationDays: '31' })).toHaveLength(1)
    expect(validateSettings({ ...ok, reservationDays: '1,5' })).toHaveLength(1)
    expect(validateSettings({ ...ok, retentionYears: '21' })).toHaveLength(1)
  })
  it('salva normalizado (vazio vira nulo) e volta igual ao carregar', () => {
    const s = toSettings({ ...ok, introText: '  Oi  ', reservationDays: '3', retentionYears: '10' })
    expect(s).toMatchObject({ intro_text: 'Oi', reservation_hours: 72, privacy_retention_years: 10 })
    const f = fromSettings(s)
    expect(f).toMatchObject({ reservationDays: '3', retentionYears: '10' })
  })
  it('prazo guardado em horas aparece em dias (arredondando para cima)', () => {
    expect(fromSettings({ ...toSettings(ok), reservation_hours: 480 }).reservationDays).toBe('20')
    expect(fromSettings({ ...toSettings(ok), reservation_hours: 36 }).reservationDays).toBe('2')
  })
})

describe('o que falta configurar', () => {
  it('lista pendências e some quando tudo está preenchido', () => {
    expect(missingSetup(EMPTY_SETTINGS)).toHaveLength(3)
    expect(missingSetup(toSettings(ok))).toEqual([])
    expect(missingSetup({ ...toSettings(ok), pix_key: null })).toContain('Nenhuma forma de pagamento pronta (Pagamentos e contatos).')
  })
})
