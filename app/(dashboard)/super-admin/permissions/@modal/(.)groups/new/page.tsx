import { NewGroupSheet } from './new-group-sheet'

// Tab title while this page or its sheet is open (HMM-508). The sheet itself
// is a client component, so the title is set here in a server page.
export const metadata = { title: 'Create Group — HMM Super Admin' }

export default function InterceptedNewGroupPage() {
  return <NewGroupSheet />
}
