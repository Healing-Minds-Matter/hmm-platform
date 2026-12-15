import type { CSSProperties } from 'react'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { certCan, loadType } from '@/lib/certifications.server'
import { defaultDesign, editStartLabel, placeholderValues, sampleValues } from '@/lib/certificate-design'
import { loadDesignVersions, signedAssetUrls } from '@/lib/designs.server'
import { CertificateDesigner } from '@/components/certifications/certificate-designer'
import { I, Icon } from '@/components/hmm/club-page-parts'
import { EDIT_COPY_HINT, EDIT_COPY_LABEL } from '@/lib/certificate-design'
import { TypeVersions } from '../type-versions'

export const metadata = { title: 'Certificate design — HMM Super Admin' }

// Story 10.3: the designer, starting from the current version, a copy of an
// older one (?from=N, Story 10.4 Sc04), or a default layout for a new design.
// Portal redesign (Dec 2026): new-look designer, with the versions below it.
export default async function CertificateDesignPage({ params, searchParams }: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ from?: string }>
}) {
  const { id } = await params
  const { from } = await searchParams
  const supabase = await createClient()
  const type = await loadType(supabase, id)
  if (!type) notFound()
  const allowed = await certCan(supabase, 'certifications.design.manage')
  const blocked = !allowed
    ? 'Only Super Admins can design certificates.'
    : type.status === 'retired' ? `${type.name} is retired. Its certificate design can’t be created or edited until the type is reactivated.` : null
  if (blocked) {
    return (
      <div data-hmm-page className="flex flex-col gap-5 p-6 max-sm:p-4">
        <section className="hmm-rise">
          <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-[12.5px] text-hmm-muted">
            <Link href={`/super-admin/certifications/${id}`} className="inline-flex min-w-0 items-center gap-1 rounded font-semibold text-hmm-link hover:underline focus:outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-hmm-focus">
              <Icon className="h-3.5 w-3.5 flex-none">{I.back}</Icon><span className="truncate">{type.name}</span>
            </Link>
            <span aria-hidden="true">/</span>
            <span aria-current="page" className="flex-none text-hmm-ink-2">Digital certificate design</span>
          </nav>
          <h1 className="mt-1.5 break-words font-[family-name:var(--font-jakarta)]! text-[28px] font-extrabold! tracking-[-0.02em]! text-hmm-ink max-sm:text-[24px]">Design · {type.name}</h1>
        </section>
        <div role="alert" className="flex items-start gap-2.5 rounded-xl bg-hmm-warn-soft px-4 py-3 text-[13.5px] text-hmm-warn">
          <Icon className="mt-px h-4 w-4 flex-none"><><circle cx="12" cy="12" r="9" /><path d="M12 8v5M12 16h.01" /></></Icon>{blocked}
        </div>
      </div>
    )
  }

  const versions = await loadDesignVersions(supabase, id)
  const current = versions[0] ?? null
  const fromVersion = from ? versions.find(v => v.version === Number(from)) ?? null : null
  const startFrom = fromVersion ?? current
  const start = startFrom?.design ?? { ...defaultDesign(), items: defaultDesign().items }
  const startLabel = editStartLabel(current?.version ?? null, startFrom?.version ?? null)
  const assets = await signedAssetUrls(versions.map(v => v.design))
  const sample = sampleValues(type)

  return (
    // data-hmm-page: redesigned page, so the portal background shows through.
    <div data-hmm-page className="flex flex-col gap-5 p-6 max-sm:p-4">
      <CertificateDesigner
        key={startFrom?.version ?? 0}
        typeId={id}
        typeName={type.name}
        lifetime={type.validity_value == null}
        start={start}
        startLabel={startLabel}
        nextVersion={(current?.version ?? 0) + 1}
        assets={assets}
        sample={sample}
        placeholders={placeholderValues(true)}
      />
      <section className="hmm-card hmm-rise min-w-0 p-5 hover:transform-none!" style={{ '--d': '180ms' } as CSSProperties} aria-label="Versions">
        <h2 className="m-0 font-[family-name:var(--font-inter)]! text-[15.5px] font-semibold! tracking-[-0.01em]! text-hmm-ink">Versions</h2>
        <p className="mt-0.5 mb-4 text-[12.5px] text-hmm-muted">{EDIT_COPY_LABEL}: {EDIT_COPY_HINT.charAt(0).toLowerCase() + EDIT_COPY_HINT.slice(1)} The version marked Current is used for new certificates.</p>
        {versions.length === 0
          ? <p className="m-0 text-[13px] text-hmm-muted">No versions yet. Save to create version 1.</p>
          : <TypeVersions typeId={id} typeName={type.name} versions={versions} assets={assets} sample={sample} placeholders={placeholderValues(true)}
              canEdit editingFrom={startFrom?.version ?? null} />}
      </section>
    </div>
  )
}
