import { useQuery } from '@tanstack/react-query'
import { useOrgId } from '@/core/organization'
import { supabase } from '@/core/supabase'
import type { FieldCondition, FieldOption, FieldType, FieldValidation } from './types'
import { siteUrl } from '@/core/hosts'

export type FormStatus = 'draft' | 'published' | 'closed' | 'archived'
export const FORM_STATUS_LABEL: Record<FormStatus, string> = { draft: 'Rascunho', published: 'Publicado', closed: 'Encerrado', archived: 'Arquivado' }
export const FORM_STATUS_CLASS: Record<FormStatus, string> = {
  draft: 'bg-muted text-muted-foreground', published: 'bg-success/15 text-success', closed: 'bg-warning/15 text-warning', archived: 'bg-muted text-muted-foreground',
}

/** Inscrição: passa por avaliação e aprovação (e-mails de resultado). Geral: enquetes, pedidos etc., sem nada disso. */
export type FormKind = 'enrollment' | 'general'
export const FORM_KIND_LABEL: Record<FormKind, string> = { enrollment: 'Inscrição', general: 'Geral' }
/** Ao virar "Geral", as mensagens de avaliação e de resultado desligam; ao voltar a "Inscrição", ligam. */
export const kindFlags = (k: FormKind) => ({ review_enabled: k === 'enrollment', approved_enabled: k === 'enrollment', rejected_enabled: k === 'enrollment', waitlist_enabled: k === 'enrollment' })

export interface FormRow {
  kind: FormKind
  /** public: qualquer pessoa; internal: só integrantes com login (renovação / pré-inscrição). */ access?: 'public' | 'internal'
  id: string; title: string; description: string | null; slug: string; cycle_id: string | null; status: FormStatus
  opens_at: string | null; closes_at: string | null; confirmation_message: string; max_responses: number | null
  privacy_text: string | null; header_image_url: string | null; header_pos_x: number; header_pos_y: number; header_zoom: number; header_height: number; header_logo_size: number; header_color: string | null; requires_consent: boolean; prevent_duplicates: boolean; send_text: string | null; review_message: string; approved_email_text: string; rejected_email_text: string; waitlist_email_text: string; privacy_enabled: boolean; send_enabled: boolean; confirmation_enabled: boolean; review_enabled: boolean; approved_enabled: boolean; rejected_enabled: boolean; waitlist_enabled: boolean; published_version_id: string | null; updated_at?: string
  form_submissions?: { count: number }[]
}
export interface FormFieldRow {
  id: string; form_id: string; field_key: string; label: string; description: string | null; field_type: FieldType; required: boolean
  sort_order: number; options: FieldOption[]; default_value: string | null; validation: FieldValidation
  condition: FieldCondition | null; member_mapping: string | null; is_active: boolean
  /** Seção que nasceu de um modelo: de qual (permite restaurar). */ source_template_id?: string | null
}
export interface SubmissionRow {
  id: string; form_id: string; form_version_id: string; answers: Record<string, unknown>; consent_given: boolean
  status: 'pending' | 'approved' | 'rejected' | 'archived'; reviewer_notes: string | null; reviewed_at: string | null
  member_id: string | null; applicant_email: string | null; submitted_at: string; edited_at?: string | null; purged_at: string | null
}
export const SUB_STATUS_LABEL = { pending: 'Pendente', approved: 'Aprovada', rejected: 'Rejeitada', archived: 'Arquivada' } as const
export const SUB_STATUS_CLASS = {
  pending: 'bg-warning/15 text-warning', approved: 'bg-success/15 text-success', rejected: 'bg-destructive/15 text-destructive', archived: 'bg-muted text-muted-foreground',
} as const

/** Endereço público do formulário (no site), para copiar e divulgar. */
export const publicUrl = (orgSlug: string, formSlug: string) => siteUrl(`/f/${orgSlug}/${formSlug}`, true)
export const slugify = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50) || 'formulario'
export const keyify = (s: string) => {
  const k = s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 36)
  return /^[a-z]/.test(k) ? k : `campo_${k}`.slice(0, 40)
}

export function useForm(id: string) {
  const orgId = useOrgId()
  return useQuery({
    queryKey: ['form', orgId, id],
    queryFn: async () => {
      const { data, error } = await supabase.from('forms').select('*').eq('id', id).single()
      if (error) throw error
      return data as FormRow
    },
  })
}

export function useFormFields(id: string) {
  const orgId = useOrgId()
  return useQuery({
    queryKey: ['form-fields', orgId, id],
    queryFn: async () => {
      const { data, error } = await supabase.from('form_fields').select('*').eq('form_id', id).order('sort_order').order('created_at')
      if (error) throw error
      return (data ?? []) as FormFieldRow[]
    },
  })
}
