'use client'

// View of one announcement (Champion redesign 12), copied from the
// Super Admin view panel (super-admin/announcements/announcement-view-panel.tsx).
// The full message and its details. No phone preview. Edit and Delete in the
// footer on the Champion's own announcements, under the card's checks (QA
// 22 Dec 2026, as in the prototype and on Super Admin).

import Link from 'next/link'
import { SheetBody } from '@/components/hmm/side-sheet'
import { EYEBROW } from '@/components/hmm/ui'
import { BASE, PRIORITY_LABEL, STATUS_LABEL, audienceText, dateTime, type ChampionAnnouncement, type AnnouncementTab } from './announcement-list'
import { AI, DANGER, PRIMARY, SECONDARY, Svg, Tags } from './announcement-parts'
import { AnnouncementSheet } from './announcement-sheet'
import { AnnouncementBody } from '@/components/hmm/announcement-body'

export function AnnouncementViewPanel({ a, tab, onClose, onDelete }: { a: ChampionAnnouncement; tab: AnnouncementTab; onClose: () => void; onDelete: () => void }) {
  const rows: [string, string][] = [
    ['Status', STATUS_LABEL[tab]],
    ['Audience', audienceText(a)],
    // Only on the Champion's own announcements: the database shares no one else's list of people.
    ...(a.recipient_count !== null && a.audience === 'specific_clubs' && !a.is_all_clubs
      ? [['People', a.recipient_count > 0 ? `${a.recipient_count} ${a.recipient_count === 1 ? 'person' : 'people'} picked` : 'Everyone in the club'] as [string, string]]
      : []),
    ['Priority', a.priority === 'standard' ? 'Standard' : PRIORITY_LABEL[a.priority]],
    ['Publishes', tab === 'drafts' ? 'Not published yet' : `${dateTime(a.publish_date)} (Sri Lanka time)`],
    ['Stops showing', a.expiry_date ? `${dateTime(a.expiry_date)} (Sri Lanka time)` : 'No end date'],
    ['Pinned', a.is_pinned ? 'Yes' : 'No'],
  ]

  return (
    <AnnouncementSheet title={a.title} extra={<Tags a={a} tab={tab} />} onClose={onClose}>
      <SheetBody>
        <section aria-labelledby="ann-view-msg">
          <h3 id="ann-view-msg" className={`${EYEBROW} mb-2`}>Message</h3>
          <AnnouncementBody body={a.body} className="text-[14px] leading-[1.6] text-hmm-ink" />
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
      <div className="flex flex-wrap items-center gap-2.5 border-t border-hmm-line px-6 py-4 max-sm:px-4">
        {/* Delete: their own, with the delete permission (the card's rule). */}
        {a.canDelete && (
          <button type="button" onClick={onDelete} aria-haspopup="dialog" className={DANGER}>
            <Svg>{AI.trash}</Svg>Delete
          </button>
        )}
        {!a.canManage && !a.canDelete && (
          <span className="inline-flex items-center gap-1.5 text-[13px] text-hmm-ink-2">
            <Svg className="h-4 w-4">{AI.eye}</Svg>View only
          </span>
        )}
        <span className="flex-1" />
        <button type="button" onClick={onClose} className={SECONDARY}>Close</button>
        {/* Edit: their own, with the publish permission (the card's rule). */}
        {a.canManage && (
          <Link href={`${BASE}/${a.id}/edit`} className={PRIMARY}>
            <Svg>{AI.edit}</Svg>Edit
          </Link>
        )}
      </div>
    </AnnouncementSheet>
  )
}
