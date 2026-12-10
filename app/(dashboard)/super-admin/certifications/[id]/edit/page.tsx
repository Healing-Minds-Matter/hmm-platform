import { loadTypeForForm } from '../../load-form-data'
import { TypeForm } from '../../type-form'

export const metadata = { title: 'Edit certification type — HMM Super Admin' }

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const { type, issued } = await loadTypeForForm(id)
  return (
    // Opened directly (not from the type's page): the same panel, as a card.
    <div data-hmm-page className="p-6 max-sm:p-4">
      <div className="mx-auto h-[min(900px,calc(100dvh-120px))] max-w-[560px] overflow-hidden rounded-2xl">
        <TypeForm type={type} issued={issued} />
      </div>
    </div>
  )
}
