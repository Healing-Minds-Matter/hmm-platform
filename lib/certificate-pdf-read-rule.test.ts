import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

// HMM-554: the storage rule that lets the app open a digital certificate PDF.
const SQL = readFileSync('supabase/migrations/20261230000001_certificate_pdfs_readable_by_holder.sql', 'utf8')
const ISSUE = readFileSync('lib/certificate-issue.server.ts', 'utf8')

describe('certificate PDF read rule (HMM-554)', () => {
  it('covers the folder the PDFs are saved in', () => {
    expect(ISSUE).toMatch(/const path = `pdfs\/\$\{cert\.holder_id\}\/\$\{cert\.id\}\//)
    expect(SQL).toMatch(/\(storage\.foldername\(name\)\)\[1\] = 'pdfs'/)
  })

  it('is read-only, for signed-in people, in the certificates bucket', () => {
    expect(SQL).toMatch(/FOR SELECT TO authenticated/)
    expect(SQL).toMatch(/bucket_id = 'certification-files'/)
    expect(SQL).not.toMatch(/FOR (INSERT|UPDATE|DELETE|ALL)/)
  })

  it('needs a visible certificate that points at this file, held by the folder owner', () => {
    expect(SQL).toMatch(/FROM public\.certificates c\s+WHERE c\.pdf_path = storage\.objects\.name\s+AND c\.holder_id::text = \(storage\.foldername\(storage\.objects\.name\)\)\[2\]/)
  })
})
