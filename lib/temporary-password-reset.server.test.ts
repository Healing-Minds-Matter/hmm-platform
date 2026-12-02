import { beforeEach, describe, expect, it, vi } from 'vitest'

// Fix B: retiring temporary passwords. Everything here runs against fakes:
// no database, no SendGrid. The real admin client is replaced by a spy, and
// the real email sender by a mock, so a slip can never reach live.

const h = vi.hoisted(() => ({
  updateUserById: vi.fn<(id: string, attrs: { password: string }) => Promise<{ error: null | { message: string } }>>(
    async () => ({ error: null })),
}))
vi.mock('server-only', () => ({}))
vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    auth: { admin: { updateUserById: h.updateUserById, getUserById: vi.fn() } },
    from: () => { throw new Error('no database in tests') },
    rpc: () => { throw new Error('no database in tests') },
  }),
}))
vi.mock('@/lib/send-email', () => ({ sendTemporaryPasswordResetNotice: vi.fn(async () => ({})) }))
vi.mock('@/lib/account-setup.server', () => ({
  hasSignedIn: vi.fn(), issueAccountSetupInvite: vi.fn(), revokeUserSessions: vi.fn(),
}))

import {
  ACTIONS, AUDIT_ACTION, buildPlan, formatApprovalFile, isUndeliverableEmail, parseApprovalFile, prepareLiveRun,
  realDeps, runLive, sendsEmail,
  type FlaggedProfile, type PlannedAction, type ResetDeps,
} from '@/lib/temporary-password-reset.server'

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const ACTOR = id(99)
const NEVER = id(1) // Gatekeeper, never signed in
const SIGNED = id(2) // Champion, has signed in
const UNKNOWN = id(3) // sign-in check fails
const SUPER = id(4)
const INACTIVE = id(5)

function profiles(): FlaggedProfile[] {
  return [
    { id: SIGNED, email: 'zz-champ@clubmail.lk', full_name: 'ZZ Champ', role: 'champion', club_id: 'c1', is_active: true },
    { id: NEVER, email: 'zz-gk@clubmail.lk', full_name: 'ZZ Gate', role: 'gatekeeper', club_id: 'c1', is_active: true },
    { id: UNKNOWN, email: 'zz-unknown@clubmail.lk', full_name: 'ZZ Unknown', role: 'gatekeeper', club_id: null, is_active: true },
    { id: SUPER, email: 'zz-sa@example.com', full_name: 'ZZ Admin', role: 'super_admin', club_id: null, is_active: true },
    { id: INACTIVE, email: 'zz-off@example.com', full_name: 'ZZ Off', role: 'gatekeeper', club_id: 'c1', is_active: false },
  ]
}

let calls: string[]
let deps: ResetDeps & { [K in keyof ResetDeps]: ReturnType<typeof vi.fn> }

beforeEach(() => {
  calls = []
  h.updateUserById.mockClear()
  const flagged = profiles()
  deps = {
    listFlaggedProfiles: vi.fn(async () => flagged),
    clubNames: vi.fn(async () => new Map([['c1', 'ZZ Club']])),
    hasSignedIn: vi.fn(async (u: string) => {
      if (u === UNKNOWN) throw new Error('rpc down')
      return u === SIGNED
    }),
    getActor: vi.fn(async (u: string) => (u === ACTOR ? { role: 'super_admin', is_active: true } : { role: 'champion', is_active: true })),
    issueSetupLink: vi.fn(async (u: string) => { calls.push(`link:${u}`); return { ok: true as const } }),
    replacePassword: vi.fn(async (u: string) => { calls.push(`password:${u}`); return true }),
    revokeSessions: vi.fn(async (u: string) => { calls.push(`sessions:${u}`); return true }),
    authEmail: vi.fn(async () => 'auth-address@example.com'),
    sendNotice: vi.fn(async (p: { to: string }) => { calls.push(`notice:${p.to}`); return {} }),
    audit: vi.fn(async () => {}),
    sleep: vi.fn(async () => {}),
  } as never
})

const WRITES = ['issueSetupLink', 'replacePassword', 'revokeSessions', 'sendNotice', 'audit'] as const

describe('buildPlan (dry run)', () => {
  it('lists each account with role, club, sign-in state and planned action', async () => {
    const plan = await buildPlan(deps)
    const byId = Object.fromEntries(plan.map(r => [r.id, r]))
    expect(byId[NEVER]).toMatchObject({ email: 'zz-gk@clubmail.lk', role: 'gatekeeper', club: 'ZZ Club', signedIn: 'never', action: ACTIONS.sendSetPasswordLink })
    expect(byId[SIGNED]).toMatchObject({ signedIn: 'yes', action: ACTIONS.replacePasswordAndNotify })
    expect(byId[UNKNOWN]).toMatchObject({ club: '-', signedIn: 'unknown', action: ACTIONS.replacePasswordAndNotify })
  })

  it('skips Super Admins, listed last', async () => {
    const plan = await buildPlan(deps)
    expect(plan.find(r => r.id === SUPER)?.action).toBe(ACTIONS.skipSuperAdmin)
    expect(plan.at(-1)?.id).toBe(SUPER)
  })

  it('deactivated accounts: password retired with NO email, whatever their address (L6)', async () => {
    const realInbox = { id: id(7), email: 'zz-off2@clubmail.lk', full_name: 'ZZ Off2', role: 'champion', club_id: 'c1', is_active: false }
    deps.listFlaggedProfiles.mockImplementation(async () => [...profiles(), realInbox])
    const plan = await buildPlan(deps)
    expect(plan.find(r => r.id === INACTIVE)).toMatchObject({ active: false, action: ACTIONS.replacePasswordNoEmail })
    expect(plan.find(r => r.id === realInbox.id)).toMatchObject({ active: false, action: ACTIONS.replacePasswordNoEmail })
    expect(plan.find(r => r.id === NEVER)?.active).toBe(true)
  })

  it('changes nothing and sends nothing', async () => {
    await buildPlan(deps)
    for (const w of WRITES) expect(deps[w]).not.toHaveBeenCalled()
  })
})

describe('approval file', () => {
  it('holds only accounts to handle, and reads back exactly', async () => {
    const plan = await buildPlan(deps)
    const text = formatApprovalFile(plan, new Date('2026-11-27T00:00:00Z'))
    expect(text).not.toContain(SUPER)
    expect(text).toContain('zz-off@example.com (gatekeeper, ZZ Club, deactivated)')
    expect([...parseApprovalFile(text)]).toEqual([
      [SIGNED, ACTIONS.replacePasswordAndNotify],
      [NEVER, ACTIONS.sendSetPasswordLink],
      [INACTIVE, ACTIONS.replacePasswordNoEmail],
      [UNKNOWN, ACTIONS.replacePasswordAndNotify],
    ])
  })

  it('ignores comments and blank lines (deleting a line = not approved)', () => {
    expect(parseApprovalFile(`# header\n\n${NEVER} send_set_password_link  # zz\n`).size).toBe(1)
  })

  it.each([
    ['not an id', 'abc send_set_password_link'],
    ['missing action', NEVER],
    ['skip action', `${SUPER} skip_super_admin`],
    ['unknown action', `${NEVER} delete_account`],
    ['extra words', `${NEVER} send_set_password_link now`],
    ['listed twice', `${NEVER} send_set_password_link\n${NEVER} send_set_password_link`],
  ])('refuses a bad file: %s', (_name, text) => {
    expect(() => parseApprovalFile(text)).toThrow()
  })
})

describe('prepareLiveRun', () => {
  const approve = (entries: [string, PlannedAction][]) => new Map(entries)

  it('only takes approved accounts whose planned action is unchanged; new accounts slip in nowhere', async () => {
    const p = await prepareLiveRun(approve([[NEVER, ACTIONS.sendSetPasswordLink]]), 50, deps)
    expect(p.batch.map(r => r.id)).toEqual([NEVER])
    expect(p.notApproved.map(r => r.id).sort()).toEqual([SIGNED, UNKNOWN, INACTIVE].sort())
  })

  it('leaves an account alone if it signed in since the dry run', async () => {
    deps.hasSignedIn.mockImplementation(async () => true)
    const p = await prepareLiveRun(approve([[NEVER, ACTIONS.sendSetPasswordLink]]), 50, deps)
    expect(p.batch).toEqual([])
    expect(p.changed.map(r => r.id)).toEqual([NEVER])
  })

  it('leaves an account alone if it became a Super Admin or was deactivated since', async () => {
    const p = await prepareLiveRun(approve([[SUPER, ACTIONS.replacePasswordAndNotify]]), 50, deps)
    expect(p.batch).toEqual([])
    expect(p.changed.map(r => r.id)).toEqual([SUPER])
  })

  it('reports approved accounts that are already done (re-run safe)', async () => {
    const done = id(7)
    const p = await prepareLiveRun(approve([[done, ACTIONS.sendSetPasswordLink]]), 50, deps)
    expect(p.notOnList).toEqual([done])
    expect(p.batch).toEqual([])
  })

  it('applies --limit and keeps the rest for the next run', async () => {
    const all = approve([[NEVER, ACTIONS.sendSetPasswordLink], [SIGNED, ACTIONS.replacePasswordAndNotify], [UNKNOWN, ACTIONS.replacePasswordAndNotify]])
    const p = await prepareLiveRun(all, 2, deps)
    expect(p.batch).toHaveLength(2)
    expect(p.deferred).toHaveLength(1)
  })

  it('changes nothing and sends nothing', async () => {
    await prepareLiveRun(approve([[NEVER, ACTIONS.sendSetPasswordLink]]), 50, deps)
    for (const w of WRITES) expect(deps[w]).not.toHaveBeenCalled()
  })
})

describe('runLive', () => {
  const batchOf = async (...ids: string[]) => (await buildPlan(deps)).filter(r => ids.includes(r.id))

  it('refuses to run unless the actor is an active Super Admin', async () => {
    const batch = await batchOf(NEVER)
    await expect(runLive({ batch, actorId: id(50), delayMs: 0, deps })).rejects.toThrow(/Super Admin/)
    deps.getActor.mockResolvedValueOnce({ role: 'super_admin', is_active: false })
    await expect(runLive({ batch, actorId: ACTOR, delayMs: 0, deps })).rejects.toThrow(/Super Admin/)
    for (const w of WRITES) expect(deps[w]).not.toHaveBeenCalled()
  })

  it('never signed in: sends a new set-password link through the invite code, nothing else', async () => {
    const [r] = await runLive({ batch: await batchOf(NEVER), actorId: ACTOR, delayMs: 0, deps })
    expect(r.outcome).toBe('link_sent')
    expect(deps.issueSetupLink).toHaveBeenCalledWith(NEVER, ACTOR)
    expect(calls).toEqual([`link:${NEVER}`])
  })

  it('signed in before: password replaced first, then sessions ended, then notice to the sign-in address', async () => {
    const [r] = await runLive({ batch: await batchOf(SIGNED), actorId: ACTOR, delayMs: 0, deps })
    expect(r.outcome).toBe('password_replaced_notice_sent')
    expect(calls).toEqual([`password:${SIGNED}`, `sessions:${SIGNED}`, 'notice:auth-address@example.com'])
    expect(deps.sendNotice).toHaveBeenCalledWith({ to: 'auth-address@example.com', fullName: 'ZZ Champ', role: 'champion' })
    expect(deps.issueSetupLink).not.toHaveBeenCalled()
  })

  it('if the password cannot be replaced, no sign-out and no email', async () => {
    deps.replacePassword.mockResolvedValueOnce(false)
    const [r] = await runLive({ batch: await batchOf(SIGNED), actorId: ACTOR, delayMs: 0, deps })
    expect(r.outcome).toBe('failed')
    expect(deps.revokeSessions).not.toHaveBeenCalled()
    expect(deps.sendNotice).not.toHaveBeenCalled()
  })

  it('flags a failed notice email or failed sign-out for a manual check', async () => {
    deps.sendNotice.mockResolvedValueOnce({ error: 'x', status: 401, reason: 'Maximum credits exceeded' })
    const [a] = await runLive({ batch: await batchOf(SIGNED), actorId: ACTOR, delayMs: 0, deps })
    expect(a).toMatchObject({ outcome: 'password_replaced_notice_failed', note: 'Maximum credits exceeded' })
    deps.revokeSessions.mockResolvedValueOnce(false)
    const [b] = await runLive({ batch: await batchOf(SIGNED), actorId: ACTOR, delayMs: 0, deps })
    expect(b.outcome).toBe('password_replaced_sessions_not_ended')
  })

  it('a failure that is not an email failure does not stop the rest', async () => {
    deps.replacePassword.mockResolvedValueOnce(false)
    const results = await runLive({ batch: await batchOf(NEVER, SIGNED, UNKNOWN), actorId: ACTOR, delayMs: 0, deps })
    expect(results.map(r => r.outcome)).toEqual(['failed', 'link_sent', 'password_replaced_notice_sent'])
    expect(results.some(r => r.emailFailed)).toBe(false)
  })

  it('a refused invite is reported as failed with its reason', async () => {
    deps.issueSetupLink.mockResolvedValueOnce({ error: 'The invite email couldn’t be sent. Please try again.' })
    const [r] = await runLive({ batch: await batchOf(NEVER), actorId: ACTOR, delayMs: 0, deps })
    expect(r).toMatchObject({ outcome: 'failed', note: 'The invite email couldn’t be sent. Please try again.' })
  })

  it('writes one audit entry per account, failures included', async () => {
    deps.replacePassword.mockResolvedValueOnce(false)
    await runLive({ batch: await batchOf(NEVER, SIGNED), actorId: ACTOR, delayMs: 0, deps })
    expect(deps.audit).toHaveBeenCalledTimes(2)
    expect(deps.audit).toHaveBeenCalledWith({ actorId: ACTOR, userId: SIGNED, details: { action: ACTIONS.replacePasswordAndNotify, outcome: 'failed', note: 'password could not be replaced (nothing changed)' } })
    expect(deps.audit).toHaveBeenCalledWith({ actorId: ACTOR, userId: NEVER, details: { action: ACTIONS.sendSetPasswordLink, outcome: 'link_sent' } })
  })

  it('a failed audit write is reported and does not stop the run', async () => {
    deps.audit.mockRejectedValueOnce(new Error('db'))
    const results = await runLive({ batch: await batchOf(NEVER, SIGNED), actorId: ACTOR, delayMs: 0, deps })
    expect(results[0].note).toMatch(/audit log entry not written/)
    expect(results).toHaveLength(2)
  })

  describe('stops at the first email failure (N2)', () => {
    // batchOf sorts by email: SIGNED (zz-champ), NEVER (zz-gk), UNKNOWN (zz-unknown)
    const order = async () => batchOf(NEVER, SIGNED, UNKNOWN)

    it('a failed notice email stops the run; later accounts are not touched', async () => {
      deps.sendNotice.mockResolvedValueOnce({ error: 'x', status: 401, reason: 'Maximum credits exceeded' })
      const results = await runLive({ batch: await order(), actorId: ACTOR, delayMs: 0, deps })
      expect(results.map(r => [r.id, r.outcome])).toEqual([
        [SIGNED, 'password_replaced_notice_failed'], [NEVER, 'not_started'], [UNKNOWN, 'not_started'],
      ])
      expect(results[0].emailFailed).toBe(true)
      expect(calls).toEqual([`password:${SIGNED}`, `sessions:${SIGNED}`])
      expect(deps.sendNotice).toHaveBeenCalledTimes(1)
      expect(deps.issueSetupLink).not.toHaveBeenCalled()
      expect(deps.replacePassword).toHaveBeenCalledTimes(1)
      expect(deps.audit).toHaveBeenCalledTimes(1)
      expect(deps.sleep).not.toHaveBeenCalled()
    })

    it('a set-password link that could not be sent stops the run', async () => {
      deps.issueSetupLink.mockResolvedValueOnce({ error: 'The invite email couldn’t be sent. Please try again.' })
      const results = await runLive({ batch: await order(), actorId: ACTOR, delayMs: 0, deps })
      expect(results.map(r => r.outcome)).toEqual(['password_replaced_notice_sent', 'failed', 'not_started'])
      expect(results[1]).toMatchObject({ id: NEVER, emailFailed: true })
      expect(deps.replacePassword).not.toHaveBeenCalledWith(UNKNOWN)
    })

    it('an unexpected error on an email account stops the run (we cannot tell if it was sent)', async () => {
      deps.issueSetupLink.mockRejectedValueOnce(new Error('boom'))
      const results = await runLive({ batch: await order(), actorId: ACTOR, delayMs: 0, deps })
      expect(results.map(r => r.outcome)).toEqual(['password_replaced_notice_sent', 'failed', 'not_started'])
    })

    it('a failed notice plus a failed sign-out also stops the run', async () => {
      deps.revokeSessions.mockResolvedValueOnce(false)
      deps.sendNotice.mockResolvedValueOnce({ error: 'x' })
      const results = await runLive({ batch: await order(), actorId: ACTOR, delayMs: 0, deps })
      expect(results.map(r => r.outcome)).toEqual(['password_replaced_sessions_not_ended', 'not_started', 'not_started'])
    })

    it('a failed sign-out alone (email sent) does not stop the run', async () => {
      deps.revokeSessions.mockResolvedValueOnce(false)
      const results = await runLive({ batch: await order(), actorId: ACTOR, delayMs: 0, deps })
      expect(results.map(r => r.outcome)).toEqual(['password_replaced_sessions_not_ended', 'link_sent', 'password_replaced_notice_sent'])
    })

    it('an unexpected error on a no-email account does not stop the run', async () => {
      deps.replacePassword.mockRejectedValueOnce(new Error('boom'))
      const plan = await buildPlan(deps)
      const batch = [plan.find(r => r.id === INACTIVE)!, plan.find(r => r.id === NEVER)!]
      const results = await runLive({ batch, actorId: ACTOR, delayMs: 0, deps })
      expect(results.map(r => r.outcome)).toEqual(['failed', 'link_sent'])
    })
  })

  it('deactivated account: password replaced and signed out, no email', async () => {
    const batch = (await buildPlan(deps)).filter(r => r.id === INACTIVE)
    const [r] = await runLive({ batch, actorId: ACTOR, delayMs: 0, deps })
    expect(r.outcome).toBe('password_replaced_no_email')
    expect(calls).toEqual([`password:${INACTIVE}`, `sessions:${INACTIVE}`])
    expect(deps.sendNotice).not.toHaveBeenCalled()
  })

  it('waits between accounts (to stay under the email limit)', async () => {
    await runLive({ batch: await batchOf(NEVER, SIGNED, UNKNOWN), actorId: ACTOR, delayMs: 5000, deps })
    expect(deps.sleep).toHaveBeenCalledTimes(2)
    expect(deps.sleep).toHaveBeenCalledWith(5000)
  })
})

describe('made-up addresses: password retired, no email', () => {
  const FAKE = id(6)
  const FAKE_SIGNED = id(8)
  beforeEach(() => {
    const withFakes = [
      ...profiles(),
      { id: FAKE, email: 'zz-fake@example.com', full_name: 'ZZ Fake', role: 'gatekeeper', club_id: 'c1', is_active: true },
      { id: FAKE_SIGNED, email: 'zz-fake2@Example.ORG', full_name: 'ZZ Fake2', role: 'champion', club_id: 'c1', is_active: true },
    ]
    deps.listFlaggedProfiles.mockImplementation(async () => withFakes)
  })

  it.each([
    ['zz@example.com', true], ['a@EXAMPLE.net', true], ['a@example.org', true], ['a@club.test', true],
    ['a@x.invalid', true], ['a@x.example', true], ['a@localhost.localhost', true], ['', true], [null, true], ['no-at-sign', true],
    ['someone@gmail.com', false], ['jayani@ensiz.com', false], ['a@myexample.com', false], ['a@example.com.lk', false],
  ])('isUndeliverableEmail(%s) = %s', (email, expected) => {
    expect(isUndeliverableEmail(email as string | null)).toBe(expected)
  })

  it('the dry run plans "no email" for them whether or not they signed in', async () => {
    const plan = await buildPlan(deps)
    expect(plan.find(r => r.id === FAKE)?.action).toBe(ACTIONS.replacePasswordNoEmail)
    expect(plan.find(r => r.id === FAKE_SIGNED)?.action).toBe(ACTIONS.replacePasswordNoEmail)
    expect(plan.find(r => r.id === NEVER)?.action).toBe(ACTIONS.sendSetPasswordLink)
    expect(sendsEmail(ACTIONS.replacePasswordNoEmail)).toBe(false)
    expect(sendsEmail(ACTIONS.sendSetPasswordLink)).toBe(true)
  })

  it('the approval file lists them and reads them back', async () => {
    const approved = parseApprovalFile(formatApprovalFile(await buildPlan(deps), new Date()))
    expect(approved.get(FAKE)).toBe(ACTIONS.replacePasswordNoEmail)
  })

  it('live: password replaced and sessions ended, but no link and no email', async () => {
    const batch = (await buildPlan(deps)).filter(r => r.id === FAKE)
    const [r] = await runLive({ batch, actorId: ACTOR, delayMs: 0, deps })
    expect(r.outcome).toBe('password_replaced_no_email')
    expect(calls).toEqual([`password:${FAKE}`, `sessions:${FAKE}`])
    expect(deps.issueSetupLink).not.toHaveBeenCalled()
    expect(deps.sendNotice).not.toHaveBeenCalled()
    expect(deps.audit).toHaveBeenCalledWith({ actorId: ACTOR, userId: FAKE, details: { action: ACTIONS.replacePasswordNoEmail, outcome: 'password_replaced_no_email' } })
  })

  it('live: if the password cannot be replaced it fails, with no sign-out', async () => {
    deps.replacePassword.mockResolvedValueOnce(false)
    const batch = (await buildPlan(deps)).filter(r => r.id === FAKE)
    const [r] = await runLive({ batch, actorId: ACTOR, delayMs: 0, deps })
    expect(r.outcome).toBe('failed')
    expect(deps.revokeSessions).not.toHaveBeenCalled()
  })

  it('live: a failed sign-out is flagged for a manual check', async () => {
    deps.revokeSessions.mockResolvedValueOnce(false)
    const batch = (await buildPlan(deps)).filter(r => r.id === FAKE)
    const [r] = await runLive({ batch, actorId: ACTOR, delayMs: 0, deps })
    expect(r.outcome).toBe('password_replaced_sessions_not_ended')
  })

  it('a Super Admin can switch any approved account to "no email" in the file (e.g. a stranger\'s real inbox)', async () => {
    const p = await prepareLiveRun(new Map([
      [NEVER, ACTIONS.replacePasswordNoEmail], [SIGNED, ACTIONS.replacePasswordNoEmail],
    ]), 50, deps)
    expect(p.batch.map(r => [r.id, r.action]).sort()).toEqual([
      [NEVER, ACTIONS.replacePasswordNoEmail], [SIGNED, ACTIONS.replacePasswordNoEmail],
    ].sort())
    expect(p.changed).toEqual([])
    const results = await runLive({ batch: p.batch, actorId: ACTOR, delayMs: 0, deps })
    expect(results.every(r => r.outcome === 'password_replaced_no_email')).toBe(true)
    expect(deps.issueSetupLink).not.toHaveBeenCalled()
    expect(deps.sendNotice).not.toHaveBeenCalled()
  })

  it('but cannot switch the other way: a made-up address approved to get email is not touched', async () => {
    const p = await prepareLiveRun(new Map([[FAKE, ACTIONS.sendSetPasswordLink]]), 50, deps)
    expect(p.batch).toEqual([])
    expect(p.changed.map(r => r.id)).toEqual([FAKE])
  })

  it('"no email" still never touches a Super Admin', async () => {
    const p = await prepareLiveRun(new Map([[SUPER, ACTIONS.replacePasswordNoEmail]]), 50, deps)
    expect(p.batch).toEqual([])
    expect(p.changed.map(r => r.id)).toEqual([SUPER])
  })

  it('a deactivated account approved to get an email is not touched', async () => {
    const p = await prepareLiveRun(new Map([[INACTIVE, ACTIONS.sendSetPasswordLink]]), 50, deps)
    expect(p.batch).toEqual([])
    expect(p.changed.map(r => r.id)).toEqual([INACTIVE])
  })
})

describe('realDeps.replacePassword', () => {
  it('sets a random password and never returns it', async () => {
    const result = await realDeps().replacePassword(SIGNED)
    expect(result).toBe(true)
    const [userId, attrs] = h.updateUserById.mock.calls[0]
    expect(userId).toBe(SIGNED)
    expect(attrs.password.length).toBeGreaterThanOrEqual(20)
    await realDeps().replacePassword(SIGNED)
    expect(h.updateUserById.mock.calls[1][1].password).not.toBe(attrs.password)
  })

  it('reports a failure as false', async () => {
    h.updateUserById.mockResolvedValueOnce({ error: { message: 'nope' } })
    expect(await realDeps().replacePassword(SIGNED)).toBe(false)
  })

  it('audit entries use the Fix B action name', () => {
    expect(AUDIT_ACTION).toBe('account.temporary_password_retired')
  })
})
