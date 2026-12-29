'use client'

// HMM-637: shown by the dashboard layout when the signed-in person's profile
// couldn't be read (a database or network fault). They stay signed in;
// "Try again" reloads the same address.

import { PROFILE_LOOKUP_ERROR_MESSAGE, PROFILE_LOOKUP_ERROR_TITLE, TRY_AGAIN_LABEL } from '@/lib/auth/profile-lookup-error'

export function ProfileLookupError() {
  return (
    <main className="flex min-h-screen items-start justify-center bg-hmm-page">
      <div data-hmm-page className="mx-auto flex w-full max-w-[640px] flex-col px-7 py-16 text-center max-[641px]:px-4 max-[641px]:py-10">
        <section role="alert" className="hmm-card flex flex-col items-center px-8 py-10 max-[641px]:px-5 max-[641px]:py-8">
          <h1 className="text-[24px] font-bold leading-tight text-hmm-ink">{PROFILE_LOOKUP_ERROR_TITLE}</h1>
          <p className="mt-3 max-w-[440px] text-[14px] leading-relaxed text-hmm-ink-2">{PROFILE_LOOKUP_ERROR_MESSAGE}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-6 inline-flex h-10 items-center rounded-xl bg-hmm-amber px-5 text-[14px] font-bold text-hmm-on-amber hover:bg-hmm-amber-hover focus:outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hmm-focus"
          >
            {TRY_AGAIN_LABEL}
          </button>
        </section>
      </div>
    </main>
  )
}
