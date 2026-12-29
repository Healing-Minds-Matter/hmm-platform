// HMM-359 AC-a: the password checklist's changes are announced to screen
// readers (polite live region). The text only changes when a rule flips, so
// it isn't read out on every key press.
export function PasswordRulesLive({ password, rules }: {
  password: string
  /** Each rule's label and whether the password meets it. */
  rules: { label: string; ok: boolean }[]
}) {
  const met = rules.filter(r => r.ok).length
  const missing = rules.filter(r => !r.ok).map(r => r.label)
  const text = !password
    ? ''
    : missing.length
      ? `${met} of ${rules.length} password requirements met. Still needed: ${missing.join(', ')}.`
      : `All ${rules.length} password requirements met.`
  return <p className="sr-only" aria-live="polite" aria-atomic="true">{text}</p>
}
