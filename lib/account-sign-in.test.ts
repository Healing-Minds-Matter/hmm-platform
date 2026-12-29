import { describe, expect, it } from 'vitest'
import { SEND_LATER_DONE } from '@/lib/account-sign-in'
import { GATEKEEPER_FORMS_TEXT } from '@/lib/champion/text'

// HMM-563: the "send later" texts name the button the Gatekeeper's page
// really has ("Resend welcome email", the shared ResendInviteButton).
describe('welcome email button name (HMM-563)', () => {
  it('the success message and the Champion help text name the real button', () => {
    expect(SEND_LATER_DONE).toContain('“Resend welcome email”')
    const help = JSON.stringify(GATEKEEPER_FORMS_TEXT)
    expect(help).toContain('press “Resend welcome email”')
    expect(help).not.toContain('Send Welcome Email')
  })
})
