import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { StrictMode, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router-dom'
import { Toaster } from 'sonner'
import { DialogHost } from '@/components/shared/DialogHost'
import { router } from '@/app/routes'
import { AuthProvider } from '@/core/auth'
import { HOSTS, hostRedirect } from '@/core/hosts'
import { blockPageZoom } from '@/core/noPageZoom'
import { releaseBootStage } from '@/core/loadingStage'
import { startGlueConnectives } from '@/core/glueConnectives'
import { applyCachedTheme } from '@/core/theme'
import '@/styles/index.css'

applyCachedTheme()
// Depois de uma publicação nova, um arquivo antigo pode sumir: recarrega uma vez em vez de deixar a tela em branco.
window.addEventListener('vite:preloadError', () => {
  try { if (sessionStorage.getItem('sigbloco:reloaded')) return; sessionStorage.setItem('sigbloco:reloaded', '1') } catch { /* segue */ }
  window.location.reload()
})
startGlueConnectives()
blockPageZoom()

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 30_000, retry: 1, refetchOnWindowFocus: false } },
})

/** App aberto: solta o fundo de carregando do boot.js, se nenhuma tela de carregando ainda precisa dele. */
function BootStage() {
  useEffect(releaseBootStage, [])
  return null
}

// Link do formato antigo ou endereço não oficial: vai para o subdomínio certo antes de desenhar qualquer coisa.
const moveTo = hostRedirect(window.location.hostname, window.location.pathname + window.location.search + window.location.hash, HOSTS)
if (moveTo) window.location.replace(moveTo)
else createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <RouterProvider router={router} />
        <Toaster position="top-center" richColors />
        <DialogHost />
        <BootStage />
      </AuthProvider>
    </QueryClientProvider>
  </StrictMode>,
)
