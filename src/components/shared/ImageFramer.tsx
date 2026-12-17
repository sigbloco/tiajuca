import * as DialogPrimitive from '@radix-ui/react-dialog'
import { Check, Minus, Plus, X } from 'lucide-react'
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { toast } from 'sonner'
import { Button, cn } from '@/components/ui/primitives'
import { friendlyError } from '@/core/errors'
import { initialFrame, MAX_ZOOM, MIN_ZOOM, panFrame, renderFrame, zoomFrame, type Frame } from './frame'

const STEP = 1.25

/**
 * Janelinha para enquadrar a foto antes de enviar: arrasta a foto dentro da máscara (dedo, mouse ou setas do teclado)
 * e ajusta o zoom com − e + (também pinça e rodinha). Devolve a foto recortada em WebP de até `size` px.
 * Aberta enquanto `file` não for nulo.
 */
export function ImageFramer({ file, shape = 'circle', size = 512, title = 'Enquadrar a foto', onCancel, onDone }: {
  file: File | null
  shape?: 'circle' | 'square'
  size?: number
  title?: string
  onCancel: () => void
  onDone: (blob: Blob) => void
}) {
  const [url, setUrl] = useState<string | null>(null)
  const [dims, setDims] = useState<{ w: number; h: number } | null>(null)
  const [frame, setFrame] = useState<Frame | null>(null)
  const [view, setView] = useState(0)
  const [busy, setBusy] = useState(false)
  const pointers = useRef(new Map<number, { x: number; y: number }>())

  useEffect(() => {
    setDims(null); setFrame(null); setBusy(false)
    if (!file) { setUrl(null); return }
    const u = URL.createObjectURL(file)
    setUrl(u)
    return () => URL.revokeObjectURL(u)
  }, [file])

  // Tamanho da máscara na tela (muda com a largura do celular).
  const [box, setBox] = useState<HTMLDivElement | null>(null)
  useEffect(() => {
    if (!box) return
    const ro = new ResizeObserver(() => setView(box.clientWidth))
    ro.observe(box)
    return () => ro.disconnect()
  }, [box])

  // Rodinha do mouse: precisa de ouvinte não passivo para a página não rolar junto.
  useEffect(() => {
    if (!box || !dims) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      setFrame((f) => f && zoomFrame(f, f.zoom * Math.exp(-e.deltaY / 400), dims.w, dims.h))
    }
    box.addEventListener('wheel', onWheel, { passive: false })
    return () => box.removeEventListener('wheel', onWheel)
  }, [box, dims])

  const pan = (dx: number, dy: number) => setFrame((f) => f && dims && view ? panFrame(f, dx, dy, view, dims.w, dims.h) : f)
  const zoomTo = (z: number) => setFrame((f) => f && dims ? zoomFrame(f, z, dims.w, dims.h) : f)

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
  }
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const map = pointers.current
    const prev = map.get(e.pointerId)
    if (!prev) return
    const others = [...map.entries()].filter(([id]) => id !== e.pointerId).map(([, p]) => p)
    map.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (others.length === 0) { pan(e.clientX - prev.x, e.clientY - prev.y); return }
    // Dois dedos: pinça muda o zoom e o meio dos dedos arrasta.
    const o = others[0]
    const before = Math.hypot(prev.x - o.x, prev.y - o.y)
    const after = Math.hypot(e.clientX - o.x, e.clientY - o.y)
    if (before > 0 && dims) setFrame((f) => f && zoomFrame(f, f.zoom * (after / before), dims.w, dims.h))
    pan((e.clientX - prev.x) / 2, (e.clientY - prev.y) / 2)
  }
  const onPointerUp = (e: PointerEvent<HTMLDivElement>) => { pointers.current.delete(e.pointerId) }

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const d = e.shiftKey ? 40 : 10
    const keys: Record<string, () => void> = {
      ArrowLeft: () => pan(-d, 0), ArrowRight: () => pan(d, 0), ArrowUp: () => pan(0, -d), ArrowDown: () => pan(0, d),
      '+': () => zoomTo((frame?.zoom ?? 1) * STEP), '=': () => zoomTo((frame?.zoom ?? 1) * STEP), '-': () => zoomTo((frame?.zoom ?? 1) / STEP),
    }
    const run = keys[e.key]
    if (run) { e.preventDefault(); run() }
  }

  const confirm = async () => {
    if (!file || !frame) return
    setBusy(true)
    try { onDone(await renderFrame(file, frame, size)) } catch (err) { toast.error(friendlyError(err)); setBusy(false) }
  }

  const scale = dims && frame && view ? view / (Math.min(dims.w, dims.h) / frame.zoom) : 0
  const round = shape === 'circle' ? 'rounded-full' : 'rounded-lg'
  return (
    <DialogPrimitive.Root open={!!file} onOpenChange={(open) => { if (!open && !busy) onCancel() }}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-[80] bg-black/50 data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <DialogPrimitive.Content className="fixed left-1/2 top-1/2 z-[90] w-[min(92vw,22rem)] -translate-x-1/2 -translate-y-1/2 space-y-4 rounded-2xl bg-card p-5 shadow-xl data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95">
          <div className="space-y-1">
            <DialogPrimitive.Title className="font-display text-xl font-bold">{title}</DialogPrimitive.Title>
            <DialogPrimitive.Description className="text-sm text-muted-foreground">Arraste a foto para posicionar e use − e + para o zoom.</DialogPrimitive.Description>
          </div>
          <div ref={setBox} tabIndex={0} role="application" aria-label="Foto: arraste ou use as setas para mover; + e − mudam o zoom"
            className="relative mx-auto aspect-square w-full max-w-[18rem] cursor-grab touch-none select-none overflow-hidden rounded-lg bg-muted outline-none focus-visible:ring-2 focus-visible:ring-ring active:cursor-grabbing"
            onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp} onKeyDown={onKeyDown}>
            {url && (
              <img src={url} alt="" draggable={false}
                onLoad={(e) => { const w = e.currentTarget.naturalWidth, h = e.currentTarget.naturalHeight; setDims({ w, h }); setFrame(initialFrame(w, h)) }}
                className={cn('pointer-events-none absolute left-0 top-0 max-w-none origin-top-left', !scale && 'invisible')}
                style={dims && frame ? { width: dims.w * scale, height: dims.h * scale, transform: `translate(${view / 2 - frame.cx * scale}px, ${view / 2 - frame.cy * scale}px)` } : undefined} />
            )}
            {/* Máscara: fora dela fica escurecido, para ver o que será cortado. */}
            <div aria-hidden className={cn('pointer-events-none absolute inset-0 ring-2 ring-inset ring-white/80', round)} style={{ boxShadow: '0 0 0 9999px rgba(0,0,0,0.55)' }} />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Button type="button" variant="outline" aria-label="Diminuir o zoom" disabled={!frame || frame.zoom <= MIN_ZOOM + 0.001} onClick={() => zoomTo((frame?.zoom ?? 1) / STEP)}><Minus className="h-5 w-5" /></Button>
            <Button type="button" variant="outline" aria-label="Aumentar o zoom" disabled={!frame || frame.zoom >= MAX_ZOOM - 0.001} onClick={() => zoomTo((frame?.zoom ?? 1) * STEP)}><Plus className="h-5 w-5" /></Button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Button type="button" variant="outline" disabled={busy} onClick={onCancel}><X className="h-4 w-4" /> Cancelar</Button>
            <Button type="button" disabled={busy || !frame} onClick={confirm}><Check className="h-4 w-4" /> {busy ? 'Preparando' : 'Usar foto'}</Button>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}
