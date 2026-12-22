import Link from 'next/link'
import { FORGOT_PASSWORD_PATH, linkProblemQuery, type LinkProblem } from '@/lib/portals'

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
    <div className="w-full font-[family-name:var(--font-inter)]">
      <h1 className="font-[family-name:var(--font-inter)]! text-[28px] font-black! leading-tight tracking-[0.28px]! text-[#012C51] sm:text-[34px] sm:tracking-[0.34px]!">
        Which portal do you use?
      </h1>
      <p className="mt-[7px] text-[15px] leading-[1.56] tracking-[0.15px] text-[#67707F] sm:text-[18px] sm:tracking-[0.18px]">
        Choose your portal to request a new password reset link.
      </p>

      {problem && (
        <div className="mt-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-[#B91C1C] sm:mt-6" role="alert">
          {MESSAGE[problem]}
        </div>
      )}

      <div className="mt-8 flex flex-col gap-3">
        {CHOICES.map(({ portal, label }) => (
          <Link
            key={portal}
            href={`${FORGOT_PASSWORD_PATH[portal]}${problem ? linkProblemQuery(problem) : ''}`}
            className="flex w-full items-center justify-center rounded-lg border border-[#D4D7E3] bg-[#FCFDFF] py-4 text-[18px] font-semibold tracking-[0.18px] text-[#012C51] transition hover:border-[#265BA2] hover:bg-[#F1F6FD]"
          >
            {label}
          </Link>
        ))}
      </div>
    </div>
  )
}
