/**
 * Enquadramento de foto numa máscara quadrada (ou redonda): a parte de contas, sem tela, para testar.
 * O estado é o ponto da imagem (em pixels da imagem) que fica no centro da máscara e o zoom (1 = o lado menor da foto cabe exato).
 */
export interface Frame { cx: number; cy: number; zoom: number }
export const MIN_ZOOM = 1
export const MAX_ZOOM = 5

/** Lado, em pixels da imagem, do quadrado que aparece dentro da máscara. */
export const visibleSide = (w: number, h: number, zoom: number) => Math.min(w, h) / zoom

/** Mantém o zoom no intervalo e o centro dentro da foto, para nunca sobrar espaço vazio na máscara. */
export function clampFrame(f: Frame, w: number, h: number): Frame {
  const zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, f.zoom))
  const half = visibleSide(w, h, zoom) / 2
  const clamp = (v: number, max: number) => Math.min(max - half, Math.max(half, v))
  return { zoom, cx: clamp(f.cx, w), cy: clamp(f.cy, h) }
}

/** Começa centralizado, sem zoom (igual ao corte automático de antes). */
export const initialFrame = (w: number, h: number): Frame => ({ cx: w / 2, cy: h / 2, zoom: 1 })

/** Arrasto de (dx, dy) pixels na tela, com a máscara de `viewport` pixels: a foto acompanha o dedo. */
export function panFrame(f: Frame, dx: number, dy: number, viewport: number, w: number, h: number): Frame {
  const scale = viewport / visibleSide(w, h, f.zoom)
  return clampFrame({ ...f, cx: f.cx - dx / scale, cy: f.cy - dy / scale }, w, h)
}

/** Muda o zoom mantendo o mesmo ponto no centro. */
export const zoomFrame = (f: Frame, zoom: number, w: number, h: number): Frame => clampFrame({ ...f, zoom }, w, h)

/** Recorte na imagem original (x, y, lado), já dentro dos limites. */
export function cropRect(f: Frame, w: number, h: number): { x: number; y: number; side: number } {
  const c = clampFrame(f, w, h)
  const side = visibleSide(w, h, c.zoom)
  return { x: c.cx - side / 2, y: c.cy - side / 2, side }
}

/** Recorta a foto no enquadramento escolhido e reduz para `size` px em WebP (leve e já no formato da máscara). */
export async function renderFrame(file: Blob, f: Frame, size: number): Promise<Blob> {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' })
  try {
    const { x, y, side } = cropRect(f, bmp.width, bmp.height)
    const out = Math.round(Math.min(size, side))
    const canvas = document.createElement('canvas')
    canvas.width = out; canvas.height = out
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Não foi possível preparar a imagem.')
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(bmp, x, y, side, side, 0, 0, out, out)
    const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/webp', 0.85))
    if (!blob) throw new Error('Não foi possível preparar a imagem.')
    return blob
  } finally {
    bmp.close()
  }
}
