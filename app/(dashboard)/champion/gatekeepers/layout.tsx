import { SavedMessageProvider } from '@/components/hmm/saved-message'

// The provider shows the short "Gatekeeper registered…" message, which
// outlives the Add panel that closes (redesign step 4b).
export default function ChampionGatekeepersLayout({
  children,
  modal,
}: {
  children: React.ReactNode
  modal: React.ReactNode
}) {
  return (
    <SavedMessageProvider>
      {children}
      {modal}
    </SavedMessageProvider>
  )
}
