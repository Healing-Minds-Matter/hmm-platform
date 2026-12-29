// HMM-567: the Champion page offers "Resend invite" only before first sign-in.
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'

describe('Champion page: Resend invite', () => {
  const page = readFileSync('app/(dashboard)/super-admin/champions/[id]/page.tsx', 'utf8')
  const button = readFileSync('app/(dashboard)/super-admin/gatekeepers/[id]/resend-invite-button.tsx', 'utf8')
  it('is shown only for an active Champion who has never signed in', () => {
    expect(page).toContain('champion.is_active ? hasSignedIn(id).then(s => !s, () => false) : Promise.resolve(false)')
    expect(page).toContain('{canResendInvite && <ResendInviteButton championId={id} />}')
  })
  it('the shared panel uses the Champion action and label for a Champion', () => {
    expect(button).toContain("championId ? resendChampionInviteAction : resendGatekeeperInviteAction")
    expect(button).toContain("championId ? 'Resend invite' : 'Resend welcome email'")
    expect(button).toContain('name="champion_id"')
  })
})
