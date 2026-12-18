// Server wrapper for a profile's Certifications section: loads the person's
// certificates, journey and the viewer's permissions, then hands them to the
// client panel. Used on the Gatekeeper and Champion detail pages.
import { createClient } from '@/lib/supabase/server'
import { loadProfileCertificates } from '@/lib/certificates.server'
import { CertificatesPanel } from '@/components/certifications/certificates-panel'
import type { CertTheme } from '@/components/certifications/cert-ui'

// openRenew: a certificate id from a list's Renew link (?renew=…), whose Renew pop-up opens straight away.
// theme: 'hmm' on redesigned pages; others keep the classic look.
export async function CertificatesSection({ holderId, holderName, openRenew, theme }: {
  holderId: string; holderName: string; openRenew?: string; theme?: CertTheme
}) {
  const supabase = await createClient()
  const data = await loadProfileCertificates(supabase, holderId)
  return <CertificatesPanel holderId={holderId} holderName={holderName} openRenew={openRenew} theme={theme} {...data} />
}
