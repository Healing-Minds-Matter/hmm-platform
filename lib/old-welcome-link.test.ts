import { readFileSync } from 'fs'
import { join } from 'path'
import { describe, expect, it } from 'vitest'

// HMM-570: an unused welcome (set-password) link must stop working once the
// account has a password from a "Forgot password?" reset, or has been signed
// into in any other way.
const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8')

describe('HMM-570: old welcome links stop working', () => {
  const auth = read('actions/auth.ts')
  const setup = read('lib/account-setup.server.ts')

  it('a successful reset cancels unused set-password links', () => {
    const reset = auth.slice(auth.indexOf('export async function resetPasswordAction'))
    const body = reset.slice(0, reset.indexOf('\nexport async function', 10))
    const update = body.indexOf('supabase.auth.updateUser({ password })')
    const cancel = body.indexOf('cancelAccountSetupInvites(user.id)')
    expect(update).toBeGreaterThan(-1)
    expect(cancel).toBeGreaterThan(update)
    expect(auth).toMatch(/import \{ cancelAccountSetupInvites \} from '@\/lib\/account-setup\.server'/)
  })

  it('a link for an account that has been signed into is treated as invalid', () => {
    const find = setup.slice(setup.indexOf('async function findLiveInvite'))
    const body = find.slice(0, find.indexOf('\n}\n'))
    expect(body).toMatch(/hasSignedIn\(invite\.user_id\)\.catch\(\(\) => true\)\) return null/)
  })

  it('the set-password page and its save both go through findLiveInvite', () => {
    expect(setup).toMatch(/export async function peekAccountSetupInvite[\s\S]*?findLiveInvite\(token\)/)
    expect(setup).toMatch(/export async function completeAccountSetup[\s\S]*?findLiveInvite\(token\)/)
  })
})
