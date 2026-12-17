import { describe, expect, it } from 'vitest'
import { clampFrame, cropRect, initialFrame, MAX_ZOOM, panFrame, zoomFrame } from './frame'

describe('enquadramento de foto', () => {
  it('começa com o quadrado do centro', () => {
    expect(cropRect(initialFrame(400, 200), 400, 200)).toEqual({ x: 100, y: 0, side: 200 })
  })
  it('arrastar para a direita mostra a parte da esquerda, sem passar da borda', () => {
    const f = panFrame(initialFrame(400, 200), 50, 0, 200, 400, 200)
    expect(cropRect(f, 400, 200).x).toBe(50)
    const far = panFrame(f, 1000, 1000, 200, 400, 200)
    expect(cropRect(far, 400, 200)).toEqual({ x: 0, y: 0, side: 200 })
  })
  it('com zoom, o arrasto anda menos na foto', () => {
    const z = zoomFrame(initialFrame(400, 400), 2, 400, 400)
    expect(cropRect(z, 400, 400)).toEqual({ x: 100, y: 100, side: 200 })
    expect(cropRect(panFrame(z, 100, 0, 200, 400, 400), 400, 400).x).toBe(0)
  })
  it('zoom fica entre 1 e o máximo, e tirar o zoom puxa o centro para dentro', () => {
    expect(clampFrame({ cx: 0, cy: 0, zoom: 99 }, 400, 400).zoom).toBe(MAX_ZOOM)
    const out = zoomFrame({ cx: 50, cy: 50, zoom: 4 }, 0.2, 400, 400)
    expect(out).toEqual({ cx: 200, cy: 200, zoom: 1 })
  })
})
