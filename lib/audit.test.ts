import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))

const insert = vi.fn()
vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({ from: () => ({ insert }) }),
}))

import { writeAuditLog } from '@/lib/audit'

// HMM-635: a failed audit write is logged, not silently dropped, and never throws.
describe('writeAuditLog', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    insert.mockReset()
  })

  it('logs a structured error (action, entity type, code) when the insert fails', async () => {
    insert.mockResolvedValue({ error: { code: '42501', message: 'denied for jane@example.com' } })
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})

    await expect(
      writeAuditLog({ actorId: 'u1', action: 'club.deactivate', entityType: 'club', entityId: 'c1', details: { email: 'jane@example.com' } }),
    ).resolves.toBeUndefined()

    expect(spy).toHaveBeenCalledTimes(1)
    expect(spy).toHaveBeenCalledWith('[audit] audit log write failed', {
      action: 'club.deactivate',
      entityType: 'club',
      code: '42501',
    })
    // No personal data in the log line.
    expect(JSON.stringify(spy.mock.calls)).not.toContain('jane@example.com')
  })

  it('does not throw when the client itself throws', async () => {
    insert.mockRejectedValue(new Error('network down'))
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    await expect(writeAuditLog({ action: 'x', entityType: 'y' })).resolves.toBeUndefined()
    expect(spy).toHaveBeenCalledWith('[audit] audit log write failed', { action: 'x', entityType: 'y', code: 'exception' })
  })

  it('logs nothing when the insert succeeds', async () => {
    insert.mockResolvedValue({ error: null })
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    await writeAuditLog({ action: 'x', entityType: 'y' })
    expect(spy).not.toHaveBeenCalled()
  })
})
