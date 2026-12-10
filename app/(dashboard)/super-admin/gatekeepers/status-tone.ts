import type { Tone } from '@/components/certifications/cert-ui'
import type { PersonCertStatus } from './gatekeeper-status'

/** Badge colour for each person status (redesigned Gatekeepers pages). */
export const STATUS_TONE: Record<PersonCertStatus, Tone> = { certified: 'ok', expiring_soon: 'warn', expired: 'bad', none: 'info', inactive: 'grey' }
