import Link from 'next/link'
import { FORGOT_PASSWORD_PATH, linkProblemQuery, type LinkProblem } from '@/lib/portals'
import { Icon } from '@/components/hmm/ui'
import { AI, Badge, HEADING, INTRO, Notice, RING } from '@/components/auth/auth-ui'

export const metadata = { title: 'Which Portal Do You Use? — HMM Platform' }

const MESSAGE: Record<LinkProblem, string> = {
  expired: 'Your reset link has expired or has already been used. Please request a new one.',
  other_browser: 'Reset links work once, and only in the browser where you asked for them. Please request a new link here, then open it in this browser.',
}

const CHOICES = [
  { portal: 'champion', label: 'Champion' },
  { portal: 'super_admin', label: 'Super Admin' },
] as const

// Where an unusable reset link lands when this browser holds no clue which
// portal it was for (HMM-539). It asks rather than guesses, and never says
// which portal an email belongs to.
export default async function WhichPortalPage({ searchParams }: { searchParams: Promise<{ error?: string | string[]; reason?: string | string[] }> }) {
  const { error, reason } = await searchParams
  const problem: LinkProblem | null = error !== 'link_expired' ? null : reason === 'other_browser' ? 'other_browser' : 'expired'

  return (
    <div className="flex flex-col gap-3.5">
      <Badge><Icon className="h-6 w-6">{AI.key}</Icon></Badge>
      <h1 className={HEADING}>Which portal do you use?</h1>
      <p className={INTRO}>Choose your portal to request a new password reset link.</p>

      {problem && <Notice tone="err" alert>{MESSAGE[problem]}</Notice>}

      {/* Two equal choices: neither is the amber main button, so the page doesn't suggest one. */}
      {CHOICES.map(({ portal, label }) => (
        <Link
          key={portal}
          href={`${FORGOT_PASSWORD_PATH[portal]}${problem ? linkProblemQuery(problem) : ''}`}
          className={`flex h-12 w-full items-center justify-center rounded-[14px] border border-hmm-line-strong bg-hmm-subtle px-5 text-[15px] font-bold text-hmm-ink transition-colors hover:border-hmm-amber ${RING}`}
        >
          {label}
        </Link>
      ))}
    </div>
  )
}
