import Link from 'next/link'
import { FORGOT_PASSWORD_PATH, linkProblemQuery } from '@/lib/portals'
import { Icon } from '@/components/hmm/ui'
import { LINK_PROBLEM_MESSAGE, linkProblemFrom } from '@/components/auth/auth-copy'
import { AI, Badge, HEADING, INTRO, Notice, RING } from '@/components/auth/auth-ui'

export const metadata = { title: 'Which Portal Do You Use? — HMM Platform' }

const CHOICES = [
  { portal: 'champion', label: 'Champion' },
  { portal: 'super_admin', label: 'Super Admin' },
] as const

// Where an unusable reset link lands when this browser holds no clue which
// portal it was for (HMM-539). It asks rather than guesses, and never says
// which portal an email belongs to.
export default async function WhichPortalPage({ searchParams }: { searchParams: Promise<{ error?: string | string[]; reason?: string | string[] }> }) {
  const { error, reason } = await searchParams
  const problem = linkProblemFrom(error, reason)

  return (
    <div className="flex flex-col gap-3.5">
      <Badge><Icon className="h-6 w-6">{AI.key}</Icon></Badge>
      <h1 className={HEADING}>Which portal do you use?</h1>
      <p className={INTRO}>Choose your portal to request a new password reset link.</p>

      {problem && <Notice tone="err" alert>{LINK_PROBLEM_MESSAGE[problem]}</Notice>}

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
