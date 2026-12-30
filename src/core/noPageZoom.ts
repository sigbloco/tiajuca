/**
 * Safari do iPhone: além do touch-action (styles/index.css), recusa o gesto de pinça da página, para a tela nunca ficar presa ampliada.
 * A pinça das fotos (PinchZoomImage) usa os próprios dedos e não depende deste gesto. Computador (trackpad) continua com o zoom normal.
 */
export function blockPageZoom() {
  if (!window.matchMedia('(pointer: coarse)').matches) return
  document.addEventListener('gesturestart', (e) => e.preventDefault(), { passive: false })
}
