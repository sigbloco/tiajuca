import { useQuery } from '@tanstack/react-query'
import { useOrganization } from '@/core/organization'
import { supabase } from '@/core/supabase'

/** Iniciais como no Google: primeira letra do primeiro nome e da última palavra do sobrenome ("Rafael Braz" → RB; só um nome → R). */
const CONNECTORS = new Set(['de', 'da', 'do', 'das', 'dos', 'e'])
export function initialsOf(name: string | null | undefined): string {
  // Só o nome completo, em palavras com letras: o apelido entre parênteses e símbolos não entram ("Rafael Braz (Rafa)" → RB).
  const words = (name ?? '').replace(/\([^)]*\)/g, ' ').split(/\s+/).filter((w) => /^\p{L}/u.test(w))
  if (words.length === 0) return '?'
  const first = words[0]
  const last = [...words.slice(1)].reverse().find((w) => !CONNECTORS.has(w.toLowerCase()))
  return ((first[0] ?? '') + (last?.[0] ?? '')).toLocaleUpperCase('pt-BR')
}

/** Tons neutros (fundo e letra) para quem não tem foto; o mesmo nome sempre cai no mesmo tom. */
const TONES = [
  { bg: '#d6d3d1', fg: '#44403c' }, { bg: '#cbd5e1', fg: '#334155' }, { bg: '#d4d4d8', fg: '#3f3f46' },
  { bg: '#e5e7eb', fg: '#374151' }, { bg: '#d1d5db', fg: '#374151' }, { bg: '#e7e5e4', fg: '#44403c' },
] as const
export function neutralTone(name: string | null | undefined): { bg: string; fg: string } {
  let h = 0
  for (const ch of (name ?? '').toLowerCase()) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return TONES[h % TONES.length]
}

const BUCKET = 'member-photos'
/** Lado da foto enviada, em pixels (já enquadrada pelo ImageFramer). */
export const PHOTO_SIZE = 512

/** Só fotos que o navegador sabe recortar. */
export const isPhotoFile = (file: File) => /^image\/(png|jpe?g|webp)$/.test(file.type)

/** Envia a foto (já enquadrada e reduzida), grava o caminho e apaga a anterior. */
export async function saveMemberPhoto(orgId: string, memberId: string, blob: Blob): Promise<void> {
  const path = `${orgId}/${memberId}/${Date.now()}.webp`
  const up = await supabase.storage.from(BUCKET).upload(path, blob, { contentType: blob.type || 'image/webp', upsert: false })
  if (up.error) throw up.error
  const { data: old, error } = await supabase.rpc('set_member_photo', { p_member: memberId, p_path: path })
  if (error) { await supabase.storage.from(BUCKET).remove([path]); throw error }
  if (old) await supabase.storage.from(BUCKET).remove([old as string])
}

export async function removeMemberPhoto(memberId: string): Promise<void> {
  const { data: old, error } = await supabase.rpc('set_member_photo', { p_member: memberId, p_path: null })
  if (error) throw error
  if (old) await supabase.storage.from(BUCKET).remove([old as string])
}

/** Fotos (endereços temporários) e iniciais do nome completo de todos do bloco, por id do integrante. Buscados uma vez e guardados por ~45 min. */
export function useMemberPhotos() {
  const { membership } = useOrganization()
  const orgId = membership?.organization_id
  return useQuery({
    queryKey: ['member-photos', orgId],
    enabled: !!orgId,
    staleTime: 45 * 60 * 1000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('member_photos', { p_org: orgId! })
      if (error) throw error
      const rows = (data ?? []) as { member_id: string; photo_path: string | null; initials: string }[]
      const urls = new Map<string, string>()
      const initials = new Map(rows.map((r) => [r.member_id, r.initials] as const))
      const withPhoto = rows.filter((r) => r.photo_path)
      if (withPhoto.length > 0) {
        const signed = await supabase.storage.from(BUCKET).createSignedUrls(withPhoto.map((r) => r.photo_path!), 3600)
        if (signed.error) throw signed.error
        const byPath = new Map((signed.data ?? []).map((s) => [s.path, s.signedUrl]))
        for (const r of withPhoto) { const u = byPath.get(r.photo_path!); if (u) urls.set(r.member_id, u) }
      }
      return { urls, initials }
    },
  })
}
