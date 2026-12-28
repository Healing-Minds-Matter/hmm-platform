'use client'

// Read-only view of one announcement (portal redesign, Dec 2026, HMM-337;
// design: the prototype's quick-view panel). Message, how it looks in the
// Gatekeeper app (HMM-480), details, and Delete and Edit.

import Link from 'next/link'
import { SheetBody } from '@/components/hmm/side-sheet'
import { EYEBROW } from '@/components/hmm/ui'
import { AUDIENCE_NAME, PRIORITY_LABEL, STATUS_LABEL, type AnnouncementRow, type AnnouncementTab } from './announcement-list'
import { AI, DANGER, PRIMARY, Svg, Tags, dateTime } from './announcement-parts'
import { AnnouncementSheet } from './announcement-sheet'
import { appSender, appTimeAgo, gatekeepersSeeIt } from './app-preview'
import { AppPreview } from './app-preview-card'
import { AnnouncementBody } from '@/components/hmm/announcement-body'

function audienceLong(a: AnnouncementRow): string {
  if (a.audience !== 'specific_clubs') return AUDIENCE_NAME[a.audience]
  if (a.is_all_clubs) return 'Specific clubs: all clubs'
  return a.club_names.length ? `Specific clubs: ${a.club_names.join(', ')}` : 'Specific clubs'
}

export function AnnouncementViewPanel({ a, tab, now, onClose, onDelete }: {
  a: AnnouncementRow
  tab: AnnouncementTab
  now: Date
  onClose: () => void
  onDelete: () => void
}) {
  const rows: [string, string][] = [
    ['Status', STATUS_LABEL[tab]],
    ['Audience', audienceLong(a)],
    ...(a.audience === 'specific_clubs' && !a.is_all_clubs
      ? [['People', a.recipient_count > 0 ? `${a.recipient_count} ${a.recipient_count === 1 ? 'person' : 'people'} picked` : 'Everyone in the chosen clubs'] as [string, string]]
      : []),
    ['Priority', PRIORITY_LABEL[a.priority]],
    ['Publishes', `${dateTime(a.publish_date)} (Sri Lanka time)`],
    ['Stops showing', a.expiry_date ? `${dateTime(a.expiry_date)} (Sri Lanka time)` : 'No end date'],
    ['Pinned in app', a.is_pinned ? 'Yes' : 'No'],
  ]

  return (
    <AnnouncementSheet title={a.title} extra={<Tags a={a} tab={tab} />} onClose={onClose}>
      <SheetBody>
        <section aria-labelledby="ann-view-msg">
          <h3 id="ann-view-msg" className={`${EYEBROW} mb-2`}>Message</h3>
          <AnnouncementBody body={a.body} className="text-[14px] leading-[1.6] text-hmm-ink" />
        </section>
        <section aria-labelledby="ann-view-app">
          <h3 id="ann-view-app" className={`${EYEBROW} mb-2`}>In the Gatekeeper app</h3>
          <AppPreview
            visible={gatekeepersSeeIt(a.audience)}
            title={a.title}
            body={a.body}
            priority={a.priority}
            pinned={a.is_pinned}
            sender={appSender(a)}
            timeAgo={appTimeAgo(a.publish_date, now)}
          />
        </section>
        <section aria-labelledby="ann-view-det">
          <h3 id="ann-view-det" className={`${EYEBROW} mb-2`}>Details</h3>
          <dl className="m-0 grid grid-cols-[minmax(110px,auto)_1fr] gap-x-4 gap-y-2.5 rounded-2xl border border-hmm-glass-line bg-hmm-subtle p-4 text-[13.5px] max-sm:grid-cols-1 max-sm:gap-y-1">
            {rows.map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="text-hmm-ink-2 max-sm:mt-1.5">{k}</dt>
                <dd className="m-0 min-w-0 break-words font-medium text-hmm-ink">{v}</dd>
              </div>
            ))}
          </dl>
        </section>
      </SheetBody>
      <div className="flex flex-wrap items-center gap-2.5 border-t border-hmm-line px-6 py-4 max-sm:px-4 max-sm:[&>*]:flex-1">
        <button type="button" onClick={onDelete} aria-haspopup="dialog" className={DANGER}>
          <Svg>{AI.trash}</Svg>Delete
        </button>
        <span className="flex-1 max-sm:hidden" />
        <Link href={`/super-admin/announcements/${a.id}/edit`} className={PRIMARY}>
          <Svg>{AI.edit}</Svg>Edit
        </Link>
      </div>
    </AnnouncementSheet>
  )
}
