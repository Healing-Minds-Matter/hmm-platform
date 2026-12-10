// Preview and open links on the Super Admin Resources pages (HMM-340): a
// stored file is only ever reached through a 1-hour signed link from
// createSignedUrl; external links are never previewed in the page.
// Made-up data only.

import { readFileSync, readdirSync } from 'node:fs'
import { join, sep } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { BUCKET, SIGNED_LINK_SECONDS, previewKind, resourceLink, type SignedUrlClient } from './resource-link'

function fakeClient(signedUrl: string | null = 'https://storage.example.test/signed/zz?token=t') {
  const createSignedUrl = vi.fn(async () => ({ data: signedUrl ? { signedUrl } : null, error: signedUrl ? null : new Error('no') }))
  const from = vi.fn(() => ({ createSignedUrl }))
  return { client: { storage: { from } } as SignedUrlClient, from, createSignedUrl }
}

describe('resourceLink', () => {
  it('signs a stored file with createSignedUrl for 1 hour, from the private bucket', async () => {
    const { client, from, createSignedUrl } = fakeClient()
    const link = await resourceLink(client, 'uploads/zz-handout.pdf')
    expect(from).toHaveBeenCalledWith('resources')
    expect(BUCKET).toBe('resources')
    expect(createSignedUrl).toHaveBeenCalledWith('uploads/zz-handout.pdf', 3600)
    expect(SIGNED_LINK_SECONDS).toBe(3600)
    expect(link).toEqual({ kind: 'file', href: 'https://storage.example.test/signed/zz?token=t' })
  })

  it('gives no link when signing fails (never falls back to another URL)', async () => {
    const { client } = fakeClient(null)
    expect(await resourceLink(client, 'uploads/zz-clip.mp4')).toBeNull()
  })

  it('uses an external link as it is and never signs it', async () => {
    const { client, createSignedUrl } = fakeClient()
    expect(await resourceLink(client, 'https://video.example.test/zz')).toEqual({ kind: 'external', href: 'https://video.example.test/zz' })
    expect(await resourceLink(client, null)).toBeNull()
    expect(createSignedUrl).not.toHaveBeenCalled()
  })
})

describe('previewKind: only signed links to stored MP4 / PDF files', () => {
  const file = { kind: 'file' as const, href: 'https://storage.example.test/signed/zz?token=t' }
  const external = { kind: 'external' as const, href: 'https://video.example.test/zz.mp4' }

  it('previews a stored MP4 video and a stored PDF document', () => {
    expect(previewKind('video', file, 'uploads/zz-clip.mp4')).toBe('video')
    expect(previewKind('document', file, 'uploads/zz-handout.pdf')).toBe('pdf')
  })

  it('never previews an external link, even one ending in .mp4 or .pdf', () => {
    expect(previewKind('video', external, 'https://video.example.test/zz.mp4')).toBeNull()
    expect(previewKind('document', external, 'https://docs.example.test/zz.pdf')).toBeNull()
  })

  it('has no preview for other file types or without a link', () => {
    expect(previewKind('document', file, 'uploads/zz-notes.docx')).toBeNull()
    expect(previewKind('video', null, 'uploads/zz-clip.mp4')).toBeNull()
  })
})

describe('source rules for the Super Admin Resources pages', () => {
  const dir = 'app/(dashboard)/super-admin/resources'
  const files = readdirSync(dir, { recursive: true, encoding: 'utf8' })
    .filter(f => /\.(tsx?|ts)$/.test(f) && !f.endsWith('.test.ts'))
    .map(f => join(dir, f).split(sep).join('/'))
  // Files the Champion portal still shares (unchanged; they make their own 1-hour links).
  const championShared = ['resource-view.tsx']

  it('no page makes a public file URL', () => {
    for (const f of files) expect(readFileSync(f, 'utf8'), f).not.toMatch(/getPublicUrl/)
  })

  it('the redesigned pages make file links only through resource-link.ts', () => {
    const signers = files.filter(f => /createSignedUrl\(/.test(readFileSync(f, 'utf8')))
      .filter(f => !championShared.some(c => f.endsWith(`/${c}`)))
    expect(signers).toEqual([`${dir}/resource-link.ts`])
  })

  it('the detail page previews only from the signed link (no external URL in <video> or <iframe>)', () => {
    const src = readFileSync(`${dir}/resource-detail.tsx`, 'utf8')
    for (const m of src.matchAll(/<(video|iframe)\b[^>]*\bsrc=\{([^}]+)\}/g)) expect(m[2].trim()).toBe('link.href')
    expect(src).toMatch(/preview === 'video' && link/)
    expect(src).toMatch(/preview === 'pdf' && link/)
  })

  it('changes the web address only through Next router (history API makes open sheets reload)', () => {
    for (const f of files) expect(readFileSync(f, 'utf8'), f).not.toMatch(/history\.(push|replace)State/)
  })
})
