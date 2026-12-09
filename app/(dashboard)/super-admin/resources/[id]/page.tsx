import { notFound } from 'next/navigation'
import { ResourceDetail } from '../resource-detail'

export const metadata = { title: 'Resource — HMM Super Admin' }

// The redesigned resource detail page (HMM-340). The Champion portal's own
// detail page still uses resource-view.tsx, unchanged.
export default async function ViewResourcePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const view = await ResourceDetail({ id })
  if (!view) notFound()
  return view
}
