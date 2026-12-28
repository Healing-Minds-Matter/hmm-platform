import { createClient } from '@/lib/supabase/client'
import { checkAttachment } from '@/lib/certificates'

// HMM-559: before a certificate form is saved, upload its chosen file
// straight to storage (see lib/certificate-attachment.server.ts) and send
// only the stored path with the form.
type Start = (meta: { name: string; size: number; type: string }) => Promise<{ path: string; token: string } | { error: string }>

export async function uploadChosenAttachment(formData: FormData, start: Start): Promise<{ error: string } | null> {
  const file = formData.get('attachment')
  if (!(file instanceof File) || file.size === 0) {
    formData.delete('attachment')
    return null
  }
  const checked = checkAttachment(file)
  if (checked && 'error' in checked) return checked
  const signed = await start({ name: file.name, size: file.size, type: file.type })
  if ('error' in signed) return signed
  const { error } = await createClient().storage.from('certification-files')
    .uploadToSignedUrl(signed.path, signed.token, file, { contentType: file.type || undefined })
  if (error) return { error: 'The attachment couldn’t be uploaded. Please try again.' }
  formData.delete('attachment')
  formData.set('attachment_path', signed.path)
  return null
}
