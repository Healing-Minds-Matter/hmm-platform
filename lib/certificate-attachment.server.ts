import 'server-only'
import { createAdminClient } from '@/lib/supabase/admin'
import { ATTACHMENT_MAX_BYTES, attachmentContentError, checkAttachment } from '@/lib/certificates'

// HMM-559: certificate attachments go straight from the browser to storage.
// Vercel refuses any request over about 4.5 MB before our code runs, so a
// file sent through the form itself (as before) crashed the page above that,
// although the stories allow 10 MB. Same pattern as resource uploads
// (actions/resources.ts):
//   1. the action checks who is asking and signs a one-time upload address
//      for a fresh path under the holder's folder;
//   2. the browser uploads the file there (lib/certificate-upload.ts);
//   3. the save sends only the path, and verifyUploadedAttachment() checks it
//      (right folder, exists, size, real PDF/JPG/PNG, not used elsewhere)
//      before anything is saved.

const BUCKET = 'certification-files'
const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}'
const START_FAILED = 'The attachment couldn’t be uploaded. Please try again.'

export type AttachmentMeta = { name: string; size: number; type: string }

export async function signAttachmentUpload(folder: string, meta: AttachmentMeta): Promise<{ path: string; token: string } | { error: string }> {
  const checked = checkAttachment(meta)
  if (!checked) return { error: 'The selected file is empty.' }
  if ('error' in checked) return checked
  const { data, error } = await createAdminClient().storage.from(BUCKET).createSignedUploadUrl(`${folder}/${crypto.randomUUID()}.${checked.ext}`)
  if (error || !data) return { error: START_FAILED }
  return { path: data.path, token: data.token }
}

export async function verifyUploadedAttachment(path: string, folder: string): Promise<{ path: string } | { error: string }> {
  const escaped = folder.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const match = new RegExp(`^${escaped}/${UUID}\\.(pdf|jpg|png)$`).exec(path)
  if (!match) return { error: 'The uploaded file reference is invalid. Please choose the file again.' }
  const admin = createAdminClient()
  const files = admin.storage.from(BUCKET)
  const { data: blob, error } = await files.download(path)
  if (error || !blob) return { error: 'The uploaded file could not be found. Please choose it again.' }
  if (blob.size > ATTACHMENT_MAX_BYTES) {
    await files.remove([path])
    return { error: 'The attachment must be 10 MB or less.' }
  }
  const bad = attachmentContentError(new Uint8Array(await blob.slice(0, 16).arrayBuffer()), match[1])
  if (bad) {
    await files.remove([path])
    return { error: bad }
  }
  // A path is issued once; it may not be pointed at again by another save.
  const [official, self] = await Promise.all([
    admin.from('certificates').select('id', { count: 'exact', head: true }).eq('attachment_path', path),
    admin.from('self_reported_certificates').select('id', { count: 'exact', head: true }).eq('attachment_path', path),
  ])
  if ((official.count ?? 0) + (self.count ?? 0) > 0) return { error: 'The uploaded file reference is invalid. Please choose the file again.' }
  return { path }
}
