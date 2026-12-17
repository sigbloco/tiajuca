import { describe, expect, it } from 'vitest'
import { areaOf, hostRedirect, type HostConfig } from './hosts'

const cfg: HostConfig = { site: 'bloco.com.br', shop: 'loja.bloco.com.br', members: 'integrantes.bloco.com.br', slug: 'bloco' }

describe('areaOf', () => {
  it('reconhece cada subdomínio', () => {
    expect(areaOf('bloco.com.br', cfg)).toBe('site')
    expect(areaOf('loja.bloco.com.br', cfg)).toBe('shop')
    expect(areaOf('integrantes.bloco.com.br', cfg)).toBe('members')
    expect(areaOf('bloco.exemplo.workers.dev', cfg)).toBe('legacy')
    expect(areaOf('loja.bloco.com.br', null)).toBe('legacy')
  })
})

describe('fotos em subdomínio próprio', () => {
  const withPhotos: HostConfig = { ...cfg, photos: 'fotos.bloco.com.br' }
  it('as fotos ficam na raiz do subdomínio delas', () => {
    expect(areaOf('fotos.bloco.com.br', withPhotos)).toBe('photos')
    expect(hostRedirect('fotos.bloco.com.br', '/', withPhotos)).toBeNull()
    expect(hostRedirect('bloco.com.br', '/bloco/fotos', withPhotos)).toBe('https://fotos.bloco.com.br/')
    expect(hostRedirect('fotos.bloco.com.br', '/bloco/fotos', withPhotos)).toBe('https://fotos.bloco.com.br/')
    expect(hostRedirect('fotos.bloco.com.br', '/site', withPhotos)).toBe('https://bloco.com.br/site')
    expect(hostRedirect('fotos.bloco.com.br', '/bloco/loja', withPhotos)).toBe('https://loja.bloco.com.br/')
  })
})

describe('hostRedirect', () => {
  it('não mexe sem configuração nem em localhost', () => {
    expect(hostRedirect('bloco.com.br', '/bloco/loja', null)).toBeNull()
    expect(hostRedirect('localhost', '/bloco/loja', cfg)).toBeNull()
  })

  it('cada parte fica no seu endereço', () => {
    expect(hostRedirect('bloco.com.br', '/', cfg)).toBeNull()
    expect(hostRedirect('bloco.com.br', '/site', cfg)).toBeNull()
    expect(hostRedirect('bloco.com.br', '/f/bloco/inscricao', cfg)).toBeNull()
    expect(hostRedirect('bloco.com.br', '/bloco/fotos', cfg)).toBeNull()
    expect(hostRedirect('loja.bloco.com.br', '/produto/camisa', cfg)).toBeNull()
    expect(hostRedirect('integrantes.bloco.com.br', '/presenca/123?naipe=a', cfg)).toBeNull()
  })

  it('links antigos da loja vão para o subdomínio da loja', () => {
    expect(hostRedirect('bloco.com.br', '/bloco/loja', cfg)).toBe('https://loja.bloco.com.br/')
    expect(hostRedirect('bloco.com.br', '/bloco/loja/consultar?codigo=AB12', cfg)).toBe('https://loja.bloco.com.br/consultar?codigo=AB12')
    expect(hostRedirect('loja.bloco.com.br', '/bloco/loja/produto/camisa', cfg)).toBe('https://loja.bloco.com.br/produto/camisa')
    expect(hostRedirect('integrantes.bloco.com.br', '/bloco/loja/carrinho', cfg)).toBe('https://loja.bloco.com.br/carrinho')
  })

  it('links antigos da área vão para o subdomínio dos integrantes', () => {
    expect(hostRedirect('bloco.com.br', '/bloco', cfg)).toBe('https://integrantes.bloco.com.br/')
    expect(hostRedirect('bloco.com.br', '/bloco/presenca?dia=2026-12-01', cfg)).toBe('https://integrantes.bloco.com.br/presenca?dia=2026-12-01')
    expect(hostRedirect('integrantes.bloco.com.br', '/bloco/membros', cfg)).toBe('https://integrantes.bloco.com.br/membros')
    expect(hostRedirect('bloco.com.br', '/bloco/previa/abc', cfg)).toBe('https://integrantes.bloco.com.br/previa/abc')
  })

  it('páginas do site abertas em outro subdomínio voltam para o site', () => {
    expect(hostRedirect('integrantes.bloco.com.br', '/f/bloco/inscricao', cfg)).toBe('https://bloco.com.br/f/bloco/inscricao')
    expect(hostRedirect('loja.bloco.com.br', '/site', cfg)).toBe('https://bloco.com.br/site')
    expect(hostRedirect('integrantes.bloco.com.br', '/privacidade', cfg)).toBe('https://bloco.com.br/privacidade')
    expect(hostRedirect('loja.bloco.com.br', '/privacidade', cfg)).toBeNull()
    expect(hostRedirect('bloco.com.br', '/privacidade', cfg)).toBeNull()
    expect(hostRedirect('loja.bloco.com.br', '/bloco/fotos', cfg)).toBe('https://bloco.com.br/bloco/fotos')
  })

  it('o login é a janela do site', () => {
    expect(hostRedirect('bloco.com.br', '/?entrar=1', cfg)).toBeNull()
    expect(hostRedirect('bloco.com.br', '/?entrar=1&voltar=%2Fperfil', cfg)).toBeNull()
    expect(hostRedirect('bloco.com.br', '/entrar', cfg)).toBe('https://bloco.com.br/?entrar=1')
    expect(hostRedirect('integrantes.bloco.com.br', '/cadastro', cfg)).toBe('https://bloco.com.br/?entrar=1')
    expect(hostRedirect('integrantes.bloco.com.br', '/entrar', cfg)).toBe('https://bloco.com.br/?entrar=1')
    expect(hostRedirect('integrantes.bloco.com.br', '/entrar?voltar=%2Fpresenca%3Fdia%3D1', cfg)).toBe('https://bloco.com.br/?entrar=1&voltar=%2Fpresenca%3Fdia%3D1')
  })

  it('endereços não oficiais (workers.dev, www) levam ao oficial', () => {
    expect(hostRedirect('bloco.x.workers.dev', '/', cfg)).toBe('https://bloco.com.br/')
    expect(hostRedirect('www.bloco.com.br', '/site', cfg)).toBe('https://bloco.com.br/site')
    expect(hostRedirect('bloco.x.workers.dev', '/bloco/loja/pedido/AB12', cfg)).toBe('https://loja.bloco.com.br/pedido/AB12')
    expect(hostRedirect('bloco.x.workers.dev', '/bloco/cobrancas', cfg)).toBe('https://integrantes.bloco.com.br/cobrancas')
  })
})
