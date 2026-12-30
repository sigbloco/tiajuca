import { useEffect, useRef, useState } from 'react'

type Point = { x: number; y: number }
const REST = { s: 1, x: 0, y: 0 }
const MAX_SCALE = 5

/**
 * Foto com zoom de pinça (dois dedos): amplia no ponto entre os dedos, acompanha o movimento deles e volta ao normal ao soltar.
 * É o único lugar do app onde o zoom é permitido; toque duplo não amplia nada, nem aqui nem no resto da página.
 */
export function PinchZoomImage({ src, alt, className }: { src: string; alt: string; className?: string }) {
  const [t, setT] = useState(REST)
  const box = useRef<HTMLDivElement>(null)
  const pts = useRef(new Map<number, Point>())
  const start = useRef<{ dist: number; mid: Point } | null>(null)

  // Com dois dedos na foto, a página não rola (o React registra touchmove como passivo, por isso o ouvinte direto).
  useEffect(() => {
    const el = box.current
    if (!el) return
    const hold = (e: TouchEvent) => { if (e.touches.length > 1 && e.cancelable) e.preventDefault() }
    el.addEventListener('touchmove', hold, { passive: false })
    return () => el.removeEventListener('touchmove', hold)
  }, [])

  /** Distância entre os dedos e ponto médio, medido a partir do centro da foto. */
  const measure = () => {
    const [a, b] = [...pts.current.values()]
    const r = box.current!.getBoundingClientRect()
    return {
      dist: Math.hypot(a.x - b.x, a.y - b.y), w: r.width, h: r.height,
      mid: { x: (a.x + b.x) / 2 - r.left - r.width / 2, y: (a.y + b.y) / 2 - r.top - r.height / 2 },
    }
  }
  const down = (e: React.PointerEvent) => {
    if (e.pointerType !== 'touch') return
    e.currentTarget.setPointerCapture(e.pointerId)
    pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (pts.current.size === 2) start.current = measure()
  }
  const move = (e: React.PointerEvent) => {
    if (!pts.current.has(e.pointerId)) return
    pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    const from = start.current
    if (!from || from.dist === 0) return
    const { dist, mid, w, h } = measure()
    const s = Math.min(MAX_SCALE, Math.max(1, dist / from.dist))
    const limit = (v: number, size: number) => { const m = (size * (s - 1)) / 2; return Math.min(m, Math.max(-m, v)) }
    setT({ s, x: limit(mid.x - from.mid.x * s, w), y: limit(mid.y - from.mid.y * s, h) })
  }
  const up = (e: React.PointerEvent) => {
    if (!pts.current.delete(e.pointerId) || pts.current.size > 1) return
    start.current = null
    setT(REST)
  }

  return (
    <div ref={box} className="overflow-hidden rounded-xl" style={{ touchAction: 'pan-y' }}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
      <img src={src} alt={alt} draggable={false} className={className}
        style={{ transform: `translate(${t.x}px, ${t.y}px) scale(${t.s})`, transition: t.s === 1 ? 'transform .2s ease-out' : 'none' }} />
    </div>
  )
}
