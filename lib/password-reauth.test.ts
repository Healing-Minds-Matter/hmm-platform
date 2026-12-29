import { describe, expect, it } from 'vitest'
import { isReauthenticationError } from '@/lib/password-reauth'

describe('isReauthenticationError (HMM-638)', () => {
  it('recognises Supabase\'s "sign in again" answer only', () => {
    expect(isReauthenticationError({ code: 'reauthentication_needed', message: 'x' })).toBe(true)
    expect(isReauthenticationError({ message: 'Password update requires reauthentication' })).toBe(true)
    expect(isReauthenticationError({ code: 'weak_password', message: 'weak' })).toBe(false)
    expect(isReauthenticationError(null)).toBe(false)
  })
})
