'use client'

// "Gatekeeper activity across Sri Lanka" (portal redesign, Dec 2026), ported
// from the prototype (Design/mockups/dashboard.html, README-activity-map.md).
// Districts are shaded by the chosen figure; the right panel goes all
// districts → a district's clubs → a club's details, with back links.
// The prototype's "Clubs by Rotary zone" view is left out (no zone data
// exists), so "Clubs by district" is the only view button.

import Link from 'next/link'
import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { MALDIVES } from '@/lib/districts'
import {
  MAP_METRICS, placeLabel, plural, rankClubs, rankGroups, searchClubs,
  type ActivityMapData, type MapClub, type MapGroup, type MapMetric, type MetricValues,
} from '@/lib/dashboard-activity-map'
import { MAP_DISTRICTS, MAP_HEIGHT, MAP_VIEWBOX, MAP_WIDTH, districtBox, dotSlots, type MapDistrict } from './geometry'
import s from './activity-map.module.css'

const METRIC_COLOR: Record<MapMetric, string> = { cert: 'var(--h-ok)', active: 'var(--hmm-amber)', exp: 'var(--h-err)', ev: 'var(--pin-navy)' }
const SHARE_COLORS = ['var(--sb1)', 'var(--sb2)', 'var(--sb3)', 'var(--sb4)', 'var(--sb5)']
const CHIP_TEXT: Record<MapMetric, (n: number) => string> = {
  cert: n => `${n} certified`, active: n => `${n} active`, exp: n => `${n} expiring`, ev: n => `${n} event${n === 1 ? '' : 's'}`,
}
const STAT_LABEL: Record<MapMetric, string> = {
  cert: 'Certified gatekeepers', active: 'Active gatekeepers', exp: 'Expiring in 90 days', ev: 'Events, next 30 days',
}
const label = (m: MapMetric) => MAP_METRICS.find(x => x.id === m)!.label
const unit = (m: MapMetric, n: number) => MAP_METRICS.find(x => x.id === m)!.unit(n)

/** Number-circle colours, as in the prototype. */
function pinColors(metric: MapMetric, v: number): [string, string] {
  if (metric === 'cert') return ['var(--h-ok)', '#0B3B2E']
  if (metric === 'active') return ['var(--hmm-amber)', '#022C51']
  if (metric === 'exp') return v >= 3 ? ['var(--h-err)', '#3B1206'] : v > 0 ? ['var(--hmm-amber)', '#022C51'] : ['var(--h-none)', 'var(--hmm-ink-2)']
  return v > 0 ? ['var(--pin-navy)', 'var(--pin-navy-fg)'] : ['var(--h-none)', 'var(--hmm-ink-2)']
}

const initials = (name: string) => name.split(/\s+/).filter(Boolean).map(w => w[0]).slice(0, 2).join('').toUpperCase()
const vars = (v: Record<string, string | number>) => v as CSSProperties
const COLOMBO = MAP_DISTRICTS.find(d => d.id === 'colombo')!

export function ActivityMap({ data }: { data: ActivityMapData }) {
  const [metric, setMetric] = useState<MapMetric>('active')
  const [group, setGroup] = useState<string | null>(null)   // district name or "Maldives"
  const [clubId, setClubId] = useState<string | null>(null)
  const [hovered, setHovered] = useState<string | null>(null)
  const paneRef = useRef<HTMLDivElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const focusNext = useRef<string | null>(null)

  // After a selection changes, move focus to where the user expects it.
  useEffect(() => {
    const sel = focusNext.current
    focusNext.current = null
    if (!sel) return
    if (sel === 'search') searchRef.current?.focus()
    else paneRef.current?.querySelector<HTMLElement>(sel)?.focus()
  }, [group, clubId])

  const districtValue = (d: MapDistrict) => data.groups[d.name]?.values[metric] ?? 0
  const max = Math.max(1, ...MAP_DISTRICTS.map(districtValue))

  function selectGroup(name: string | null, focus?: string) {
    setHovered(null)   // a hovered or focused row can unmount without a leave/blur event
    setClubId(null)
    setGroup(prev => (name && name !== prev ? name : null))
    focusNext.current = focus ?? null
  }
  function openClub(c: MapClub) {
    setHovered(null)
    setGroup(c.district)
    setClubId(c.id)
    focusNext.current = '[data-back]'
  }

  const inset = (group && MAP_DISTRICTS.find(d => d.name === group)) || COLOMBO
  const insetGroup = data.groups[inset.name]
  const maldives = data.groups[MALDIVES]
  const club = clubId ? data.clubs.find(c => c.id === clubId) ?? null : null

  return (
    <article className={`hmm-card hmm-rise ${s.card} min-w-0 px-[22px] py-5 max-sm:p-[18px]`} style={vars({ '--d': '240ms' })}>
      <div className="mb-4 flex flex-wrap items-start gap-x-3 gap-y-2.5">
        <div className="min-w-0 flex-[1_1_220px]">
          <h2 className="font-[family-name:var(--font-inter)]! text-[15.5px] font-semibold! tracking-[-0.01em]! text-hmm-ink">Gatekeeper activity across Sri Lanka</h2>
          <p className="mt-0.5 text-[12.5px] text-hmm-muted">Each district is shaded by gatekeeper activity. Select a district to see its clubs and gatekeepers</p>
        </div>
        <ClubSearch clubs={data.clubs} inputRef={searchRef} onPick={openClub} />
      </div>

      <div className={s.tabs}>
        <div className={s.seg} role="group" aria-label="Map figure">
          {MAP_METRICS.map(m => (
            <button key={m.id} type="button" aria-pressed={metric === m.id} onClick={() => setMetric(m.id)}>{m.label}</button>
          ))}
        </div>
        {/* The prototype's second view, "Clubs by Rotary zone", is left out
            (no zone data), so this is the only view. Selecting it goes back to
            all districts. */}
        <div className={s.seg} role="group" aria-label="Map view">
          <button type="button" aria-pressed="true" onClick={() => selectGroup(null)}>Clubs by district</button>
        </div>
      </div>

      <div className={s.grid}>
        <div className={s.mapCol}>
          <div className={s.stage}>
            <div className={s.map}>
              <svg viewBox={MAP_VIEWBOX} aria-hidden="true">
                <path className={s.grat} d="M0 120H450M0 300H450M0 480H450M0 660H450M150 0V793M300 0V793" />
                <g className={s.base}>{MAP_DISTRICTS.map(d => <path key={d.id} d={d.path} />)}</g>
                <g>
                  {MAP_DISTRICTS.map(d => {
                    const v = districtValue(d)
                    return (
                      <path
                        key={d.id}
                        d={d.path}
                        className={`${s.shape} ${d.name === group ? s.sel : ''} ${d.name === hovered ? s.hov : ''}`}
                        style={{ fill: v ? METRIC_COLOR[metric] : 'var(--isl-a)', fillOpacity: v ? +(0.14 + 0.66 * (v / max)).toFixed(2) : 1 }}
                        onClick={() => selectGroup(d.name)}
                        onMouseEnter={() => setHovered(d.name)}
                        onMouseLeave={() => setHovered(null)}
                      />
                    )
                  })}
                </g>
              </svg>
              {MAP_DISTRICTS.map((d, i) => {
                const g = data.groups[d.name]
                if (!g) return null
                const v = g.values[metric]
                const [bg, fg] = pinColors(metric, v)
                const text = `${d.name} · ${unit(metric, v)} (${plural(g.clubs.length, 'club')})`
                return (
                  <button
                    key={d.id}
                    type="button"
                    className={`${s.pin} ${d.pin[0] > 270 ? s.left : ''} ${v === 0 ? s.zero : ''} ${d.name === hovered ? s.hl : ''}`}
                    aria-pressed={d.name === group}
                    aria-label={text}
                    onClick={() => selectGroup(d.name)}
                    style={vars({
                      '--x': `${(d.pin[0] / MAP_WIDTH) * 100}%`, '--y': `${(d.pin[1] / MAP_HEIGHT) * 100}%`,
                      '--s': `${Math.round(20 + 14 * Math.sqrt(v / max))}px`, '--pin-bg': bg, '--pin-fg': fg, '--pd': `${(i % 7) * 0.4}s`,
                    })}
                  >
                    {v}<span className={s.pinLabel} aria-hidden="true">{text}</span>
                  </button>
                )
              })}
            </div>

            {maldives ? (
              <button type="button" className={s.maldives} aria-pressed={group === MALDIVES} onClick={() => selectGroup(MALDIVES)}>
                Maldives · {plural(maldives.clubs.length, 'club')}
              </button>
            ) : (
              <span className={s.maldives}>Maldives · 0 clubs</span>
            )}

            <Inset key={`${inset.id}-${metric}`} district={inset} group={insetGroup} metric={metric} on={group === inset.name}
              onSelect={() => { if (group !== inset.name) selectGroup(inset.name) }} />
          </div>

          <div className={s.legend}>
            <span><i className={s.ramp} style={vars({ '--rc': METRIC_COLOR[metric] })} />Darker shade = higher value · {label(metric)}</span>
            {data.withoutDistrict > 0 && (
              <span>
                <Link href="/super-admin/clubs" className="rounded font-semibold text-hmm-link hover:underline focus:outline-none focus-visible:outline-2 focus-visible:outline-hmm-focus">
                  {plural(data.withoutDistrict, 'club')} without a district →
                </Link>
              </span>
            )}
            <span className={s.note}>District shapes: svg-maps (CC BY 4.0).</span>
          </div>
        </div>

        <div className="flex min-w-0 flex-col" ref={paneRef} aria-live="polite">
          {club ? (
            <ClubDetails
              key={`c-${club.id}`}
              club={club}
              metric={metric}
              backLabel={group ? `← ${group}` : '← All districts'}
              onBack={() => {
                if (group) { focusNext.current = `[data-club-row="${club.id}"]`; setClubId(null) }
                else { focusNext.current = 'search'; setClubId(null) }
              }}
            />
          ) : group ? (
            <GroupPanel
              key={`g-${group}`}
              name={group}
              group={data.groups[group]}
              metric={metric}
              onBack={() => selectGroup(null, `[data-group-row="${group}"]`)}
              onClub={c => { setClubId(c.id); focusNext.current = '[data-back]' }}
            />
          ) : (
            <AllDistricts
              key="all"
              data={data}
              metric={metric}
              onGroup={name => selectGroup(name, '[data-back]')}
              onHover={setHovered}
            />
          )}
        </div>
      </div>
    </article>
  )
}

// ── Close-up ─────────────────────────────────────────────────────────────────

function Inset({ district, group, metric, on, onSelect }: {
  district: MapDistrict; group: MapGroup | undefined; metric: MapMetric; on: boolean; onSelect: () => void
}) {
  const clubs = group?.clubs ?? []
  const [bx, by, bw, bh] = districtBox(district)
  const pad = Math.max(bw, bh) * 0.06
  const scale = Math.max(bw, bh) / 77
  const slots = dotSlots(district, clubs.length)
  const cmax = Math.max(1, ...clubs.map(c => c.values[metric]))
  const heading = `${district.name} close-up · ${plural(clubs.length, 'club')}`
  return (
    <button type="button" className={`${s.inset} ${s.insetSwap} ${on ? s.on : ''}`} aria-label={`${heading}. Show its clubs`} onClick={onSelect}>
      <span className={s.insetHead}>{heading}</span>
      <svg viewBox={`${bx - pad} ${by - pad} ${bw + pad * 2} ${bh + pad * 2}`} aria-hidden="true">
        <path className={s.insetShape} d={district.path} style={{ strokeWidth: +(0.6 * scale).toFixed(2) }} />
        {clubs.map((c, i) => {
          const v = c.values[metric]
          return (
            <circle key={c.id} className={`${s.dot} ${v ? '' : s.zero}`} cx={slots[i][0]} cy={slots[i][1]}
              r={+((1.6 + 2.2 * Math.sqrt(v / cmax)) * scale).toFixed(2)}
              style={{ fill: v ? METRIC_COLOR[metric] : 'var(--h-none)', strokeWidth: +(0.5 * scale).toFixed(2) }}>
              <title>{`${c.name}: ${v}`}</title>
            </circle>
          )
        })}
      </svg>
    </button>
  )
}

// ── Right panel: all districts ───────────────────────────────────────────────

function AllDistricts({ data, metric, onGroup, onHover }: {
  data: ActivityMapData; metric: MapMetric; onGroup: (name: string) => void; onHover: (name: string | null) => void
}) {
  const rows = rankGroups(data.groups, metric)
  const vals = rows.map(g => g.values[metric])
  const sum = vals.reduce((a, b) => a + b, 0)
  const rest = vals.slice(5).reduce((a, b) => a + b, 0)
  const pct = (v: number) => (sum ? Math.round((v / sum) * 100) : 0)
  const slDistricts = rows.filter(g => g.name !== MALDIVES).length
  const where = `${plural(slDistricts, 'district')}${data.groups[MALDIVES] ? ' and the Maldives' : ''}`

  if (!rows.length) {
    return (
      <div className={`${s.pane} ${s.swap} flex-1`}>
        <p className={s.none}>No club has a district yet, so the map is empty. Set each club&apos;s district on the Clubs page.</p>
        <Link href="/super-admin/clubs" className="self-start rounded text-[13px] font-semibold text-hmm-link hover:underline focus:outline-none focus-visible:outline-2 focus-visible:outline-hmm-focus">Go to Clubs →</Link>
      </div>
    )
  }

  return (
    <div className={`${s.pane} ${s.swap} flex-1`}>
      <div className={s.hero}><b>{data.totals[metric]}</b><span>{label(metric)}</span></div>
      <div className={s.meta}>
        {plural(data.placedClubs, 'club')} across {where}
        {metric === 'ev' && data.hasAllClubEvents && <> · Events for all clubs count in every district</>}
      </div>
      {sum > 0 && (
        <div className={s.share} role="img" aria-label={`Share of ${label(metric).toLowerCase()} by district`}>
          {rows.slice(0, 5).map((g, k) => vals[k] ? (
            <i key={g.name} title={`${g.name} · ${vals[k]}`} style={{ width: `${(vals[k] / sum) * 100}%`, background: SHARE_COLORS[k], animationDelay: `${k * 60}ms` }} />
          ) : null)}
          {rest > 0 && <i title={`${rows.length - 5} others · ${rest}`} style={{ width: `${(rest / sum) * 100}%`, background: 'var(--sb-rest)', animationDelay: '300ms' }} />}
        </div>
      )}
      <div className={s.ranked} role="group" aria-label="Districts">
        {rows.map((g, k) => (
          <button
            key={g.name}
            type="button"
            className={s.rankRow}
            data-group-row={g.name}
            onClick={() => onGroup(g.name)}
            onMouseEnter={() => onHover(g.name)}
            onMouseLeave={() => onHover(null)}
            onFocus={() => onHover(g.name)}
            onBlur={() => onHover(null)}
          >
            <span className={s.swatch} style={{ background: k < 5 ? SHARE_COLORS[k] : 'var(--sb-rest)' }} />
            <span className={s.rankName}>{g.name}<small>{plural(g.clubs.length, 'club')}</small></span>
            <span className={s.pct}>{pct(vals[k])}%</span>
            <b className={s.rankVal}>{vals[k]}</b>
          </button>
        ))}
      </div>
      <p className={s.hint}>Select a district to see its clubs.</p>
    </div>
  )
}

// ── Right panel: one district (or the Maldives) ──────────────────────────────

function GroupPanel({ name, group, metric, onBack, onClub }: {
  name: string; group: MapGroup | undefined; metric: MapMetric; onBack: () => void; onClub: (c: MapClub) => void
}) {
  const district = MAP_DISTRICTS.find(d => d.name === name)
  const clubs = rankClubs(group?.clubs ?? [], metric)
  const values: MetricValues = group?.values ?? { cert: 0, active: 0, exp: 0, ev: 0 }
  const cmax = Math.max(1, ...clubs.map(c => c.values[metric]))
  const worst = [...clubs].sort((a, b) => b.values.exp - a.values.exp)[0]

  return (
    <div className={`${s.pane} ${s.swap} flex-1`}>
      <button type="button" className={s.link} data-back onClick={onBack}>← All districts</button>
      <div className={s.head}>
        <div className={s.badge} aria-hidden="true">{name[0]}</div>
        <div className="min-w-0">
          <h3>{name}</h3>
          <span className={s.sub}>{district ? `${district.province} Province` : 'Outside Sri Lanka'}</span>
        </div>
      </div>
      <div className={s.hero}><b>{values[metric]}</b><span>{label(metric)}</span></div>
      <div className={s.chips}>
        {MAP_METRICS.filter(m => m.id !== metric).map(m => (
          <span key={m.id} className={s.chip}><i style={{ background: METRIC_COLOR[m.id] }} />{CHIP_TEXT[m.id](values[m.id])}</span>
        ))}
      </div>
      {values.exp > 0 && metric !== 'exp' && worst && (
        <div className={s.alert}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 7v6M12 17h.01" /></svg>
          <span>{plural(values.exp, 'certification')} expire{values.exp === 1 ? 's' : ''} within 90 days, most at {worst.name}.</span>
        </div>
      )}
      <div className={s.meta}>{plural(clubs.length, 'club')} · {plural(group?.champions ?? 0, 'champion')}</div>
      <div className={s.listHead}><b>Clubs</b><span>by {label(metric).toLowerCase()}</span></div>
      {clubs.length ? (
        <div className={`${s.rows} ${clubs.length > 4 ? s.scroll : ''}`} role="group" aria-label={`Clubs in ${name}`}>
          {clubs.map(c => {
            const v = c.values[metric]
            return (
              <button key={c.id} type="button" className={s.row} data-club-row={c.id} onClick={() => onClub(c)}
                aria-label={`${c.name}: ${unit(metric, v)}`}>
                <span className={s.rowName}>
                  <b>{c.name}</b>
                  <span className={s.rowSub}>
                    {c.champions.length ? (
                      <><span className={s.role}>Champion</span><span>{c.champions[0]}{c.champions.length > 1 && <span className={s.plus}> +{c.champions.length - 1}</span>}</span></>
                    ) : <span className={s.warnText}>No active Champion</span>}
                  </span>
                </span>
                <span className={s.val}>
                  <b>{v}</b>
                  <span className={s.bar}><i style={{ width: `${Math.round((v / cmax) * 100)}%`, background: METRIC_COLOR[metric] }} /></span>
                </span>
              </button>
            )
          })}
        </div>
      ) : (
        <p className={s.none}>No clubs in this district yet.</p>
      )}
    </div>
  )
}

// ── Right panel: one club ────────────────────────────────────────────────────

function ClubDetails({ club, metric, backLabel, onBack }: { club: MapClub; metric: MapMetric; backLabel: string; onBack: () => void }) {
  return (
    <div className={`${s.pane} ${s.swap} flex-1`}>
      <button type="button" className={s.link} data-back onClick={onBack}>{backLabel}</button>
      <div className={s.head}>
        <div className={s.badge} aria-hidden="true">{club.name[0]}</div>
        <div className="min-w-0">
          <span className={s.eyebrow}>Club</span>
          <h3>{club.name}</h3>
          <span className={s.sub}>{placeLabel(club.district)}</span>
        </div>
      </div>
      <div className={s.stats}>
        {(['cert', 'active', 'exp', 'ev'] as MapMetric[]).map(m => (
          <div key={m} className={`${s.stat} ${m === metric ? s.on : ''} ${m === 'exp' && club.values.exp >= 3 ? s.warn : ''}`}>
            <b>{club.values[m]}</b><span>{STAT_LABEL[m]}</span>
          </div>
        ))}
      </div>
      <div className={s.listHead}><b>Champions</b><span>{club.champions.length}</span></div>
      {club.champions.length ? (
        <ul className={s.champs}>
          {club.champions.map(n => <li key={n}><span className={s.avatar} aria-hidden="true">{initials(n)}</span><b>{n}</b></li>)}
        </ul>
      ) : (
        <p className={s.none}>No active Champion</p>
      )}
      <div className={s.foot}>
        <Link
          href={`/super-admin/clubs/${club.id}`}
          className="inline-flex h-9 items-center rounded-[10px] border border-hmm-line-strong bg-hmm-surface px-3.5 text-[13px] font-semibold text-hmm-ink transition-colors hover:bg-hmm-subtle focus:outline-none focus-visible:outline-2 focus-visible:outline-hmm-focus"
        >
          View club →
        </Link>
      </div>
    </div>
  )
}

// ── Club search ──────────────────────────────────────────────────────────────

function ClubSearch({ clubs, inputRef, onPick }: { clubs: MapClub[]; inputRef: React.RefObject<HTMLInputElement | null>; onPick: (c: MapClub) => void }) {
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const id = useId()
  const results = useMemo(() => searchClubs(clubs, q), [clubs, q])
  const shown = open && q.trim() !== ''

  function pick(c: MapClub) {
    setQ('')
    setOpen(false)
    setActive(-1)
    onPick(c)
  }
  function onKey(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (!results.length) return
      e.preventDefault()
      setOpen(true)
      setActive(a => (a + (e.key === 'ArrowDown' ? 1 : -1) + results.length) % results.length)
    } else if (e.key === 'Enter') {
      if (shown && results.length) { e.preventDefault(); pick(results[Math.max(active, 0)]) }
    } else if (e.key === 'Escape') {
      setQ('')
      setOpen(false)
      setActive(-1)
    }
  }

  return (
    <div className={s.csr}>
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
      <input
        ref={inputRef}
        type="search"
        autoComplete="off"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={shown}
        aria-controls={`${id}-list`}
        aria-activedescendant={shown && active >= 0 ? `${id}-${active}` : undefined}
        aria-label="Search clubs"
        placeholder="Search clubs"
        value={q}
        onChange={e => { setQ(e.target.value); setOpen(true); setActive(-1) }}
        onKeyDown={onKey}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 120)}
      />
      {shown && (
        <ul id={`${id}-list`} className={s.csrList} role="listbox" aria-label="Clubs">
          {results.length ? results.map((c, i) => (
            <li key={c.id} id={`${id}-${i}`} role="option" aria-selected={i === active}
              onMouseDown={e => { e.preventDefault(); pick(c) }}>
              <b>{c.name}</b><small>{placeLabel(c.district)}</small>
            </li>
          )) : <li className={s.csrEmpty} role="option" aria-selected={false} aria-disabled="true">No club matches “{q.trim()}”</li>}
        </ul>
      )}
    </div>
  )
}
