import { beforeEach, describe, expect, it, vi } from 'vitest'

// HMM-559: files are uploaded straight to storage; the save only carries the
// path, which must be checked before it's used.
const s = vi.hoisted(() => ({ blob: null as Blob | null, used: 0, removed: [] as string[], signed: [] as string[] }))
vi.mock('server-only', () => ({}))
vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    storage: { from: () => ({
      download: async () => (s.blob ? { data: s.blob, error: null } : { data: null, error: { message: 'not found' } }),
      remove: async (p: string[]) => { s.removed.push(...p); return { error: null } },
      createSignedUploadUrl: async (p: string) => { s.signed.push(p); return { data: { path: p, token: 't' }, error: null } },
    }) },
    from: () => ({ select: () => ({ eq: async () => ({ count: s.used }) }) }),
  }),
}))

import { signAttachmentUpload, verifyUploadedAttachment } from './certificate-attachment.server'

const HOLDER = '11111111-2222-4333-8444-555555555555'
const PATH = `certificates/${HOLDER}/aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee.pdf`
const pdf = (size: number) => new Blob([new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d]), new Uint8Array(Math.max(0, size - 5))])

beforeEach(() => { s.blob = pdf(6 * 1024 * 1024); s.used = 0; s.removed = []; s.signed = [] })

describe('verifyUploadedAttachment', () => {
  it('a 6 MB PDF in the holder’s folder is accepted', async () => {
    expect(await verifyUploadedAttachment(PATH, `certificates/${HOLDER}`)).toEqual({ path: PATH })
  })
  it('a path in someone else’s folder, or in another shape, is refused', async () => {
    const other = '99999999-2222-4333-8444-555555555555'
    expect(await verifyUploadedAttachment(PATH, `certificates/${other}`)).toHaveProperty('error')
    expect(await verifyUploadedAttachment(`${PATH}/../x.pdf`, `certificates/${HOLDER}`)).toHaveProperty('error')
    expect(await verifyUploadedAttachment(PATH.replace('.pdf', '.exe'), `certificates/${HOLDER}`)).toHaveProperty('error')
  })
  it('over 10 MB → refused and the file removed', async () => {
    s.blob = pdf(10 * 1024 * 1024 + 1)
    expect(await verifyUploadedAttachment(PATH, `certificates/${HOLDER}`)).toEqual({ error: 'The attachment must be 10 MB or less.' })
    expect(s.removed).toEqual([PATH])
  })
  it('not really a PDF → refused and removed', async () => {
    s.blob = new Blob(['hello world, not a pdf'])
    expect((await verifyUploadedAttachment(PATH, `certificates/${HOLDER}`) as { error: string }).error).toMatch(/isn’t a real PDF/)
    expect(s.removed).toEqual([PATH])
  })
  it('missing, or already used by another certificate → refused', async () => {
    s.blob = null
    expect(await verifyUploadedAttachment(PATH, `certificates/${HOLDER}`)).toHaveProperty('error')
    s.blob = pdf(100); s.used = 1
    expect(await verifyUploadedAttachment(PATH, `certificates/${HOLDER}`)).toHaveProperty('error')
  })
})

describe('signAttachmentUpload', () => {
  it('a fresh path under the folder, with the right extension', async () => {
    const r = await signAttachmentUpload(`self/${HOLDER}`, { name: 'Scan.JPG', size: 7_000_000, type: 'image/jpeg' })
    expect(r).toHaveProperty('token')
    expect(s.signed[0]).toMatch(new RegExp(`^self/${HOLDER}/[0-9a-f-]{36}\\.jpg$`))
  })
  it('wrong type or over 10 MB → no address', async () => {
    expect(await signAttachmentUpload('x', { name: 'a.txt', size: 10, type: 'text/plain' })).toHaveProperty('error')
    expect(await signAttachmentUpload('x', { name: 'a.pdf', size: 11 * 1024 * 1024, type: 'application/pdf' })).toHaveProperty('error')
    expect(s.signed).toEqual([])
  })
})
