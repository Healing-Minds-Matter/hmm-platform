// Resources list rules (HMM-340): type / search / category filtering, the
// Published column's sort, the header's count line, and the Length column.
// Made-up data only.

import { describe, expect, it } from 'vitest'
import {
  categoryOptions, clock, countLine, fileExt, filterResources, lengthLabel, listHref, parseListParams,
  publicationNote, resourceStatus, showingLine, sortResources, typeCounts, type ListParams, type ResourceListRow,
} from './resource-list'

const row = (over: Partial<ResourceListRow>): ResourceListRow => ({
  id: 'id-0',
  title: 'ZZ Test resource',
  type: 'video',
  category: 'ZZ Wellbeing',
  status: 'published',
  publication_date: '2026-12-01',
  created_at: '2026-11-30T10:00:00Z',
  content_url: null,
  has_text: false,
  duration_seconds: null,
  estimated_completion: null,
  link: null,
  ...over,
})

const ROWS = [
  row({ id: 'a', title: 'ZZ Listening skills', type: 'video', category: 'ZZ Skills', publication_date: '2026-12-05' }),
  row({ id: 'b', title: 'ZZ Crisis lines handout', type: 'document', category: 'ZZ Support', publication_date: '2026-11-20' }),
  row({ id: 'c', title: 'ZZ Looking after yourself', type: 'article', category: 'ZZ Skills', publication_date: '2026-12-09' }),
  row({ id: 'd', title: 'ZZ Draft notes', type: 'article', category: null, status: 'draft', publication_date: '2026-12-02' }),
]
const ALL: ListParams = { q: '', type: '', category: '', sort: 'newest' }

describe('filterResources', () => {
  it('filters by type tab', () => {
    expect(filterResources(ROWS, { ...ALL, type: 'article' }).map(r => r.id)).toEqual(['c', 'd'])
    expect(filterResources(ROWS, { ...ALL, type: 'document' }).map(r => r.id)).toEqual(['b'])
  })

  it('searches titles only, ignoring case', () => {
    expect(filterResources(ROWS, { ...ALL, q: 'LISTENING' }).map(r => r.id)).toEqual(['a'])
    expect(filterResources(ROWS, { ...ALL, q: 'zz skills' })).toEqual([]) // a category, not a title
  })

  it('filters by category name', () => {
    expect(filterResources(ROWS, { ...ALL, category: 'ZZ Skills' }).map(r => r.id)).toEqual(['c', 'a'])
  })

  it('combines type, search and category', () => {
    expect(filterResources(ROWS, { ...ALL, type: 'video', category: 'ZZ Skills', q: 'skills' }).map(r => r.id)).toEqual(['a'])
    expect(filterResources(ROWS, { ...ALL, type: 'document', category: 'ZZ Skills' })).toEqual([])
  })
})

describe('sorting from the Published column header', () => {
  it('newest publication date first by default, oldest first when switched', () => {
    expect(filterResources(ROWS, ALL).map(r => r.id)).toEqual(['c', 'a', 'd', 'b'])
    expect(filterResources(ROWS, { ...ALL, sort: 'oldest' }).map(r => r.id)).toEqual(['b', 'd', 'a', 'c'])
  })

  it('breaks ties by when it was added, then id, so the order never jumps', () => {
    const tied = [
      row({ id: 'y', publication_date: '2026-12-01', created_at: '2026-11-01T00:00:00Z' }),
      row({ id: 'x', publication_date: '2026-12-01', created_at: '2026-11-01T00:00:00Z' }),
      row({ id: 'z', publication_date: '2026-12-01', created_at: '2026-11-02T00:00:00Z' }),
    ]
    expect(sortResources(tied, 'newest').map(r => r.id)).toEqual(['z', 'x', 'y'])
    expect(sortResources(tied, 'oldest').map(r => r.id)).toEqual(['x', 'y', 'z'])
  })
})

describe('list parameters', () => {
  it('reads today’s URL names and ignores unknown values', () => {
    expect(parseListParams({ q: '  zz ', type: 'video', category: 'ZZ Skills', sort: 'oldest' }))
      .toEqual({ q: 'zz', type: 'video', category: 'ZZ Skills', sort: 'oldest' })
    expect(parseListParams({ type: 'podcast', sort: 'sideways' })).toEqual(ALL)
  })

  it('writes only what differs from the defaults', () => {
    expect(listHref(ALL)).toBe('/super-admin/resources')
    expect(listHref({ q: 'zz', type: 'article', category: 'ZZ Skills', sort: 'oldest' }))
      .toBe('/super-admin/resources?q=zz&category=ZZ+Skills&sort=oldest&type=article')
  })
})

describe('counts', () => {
  it('the count line comes from the real rows', () => {
    expect(countLine(ROWS)).toBe('4 resources · 1 video · 1 document · 2 articles')
    expect(countLine([])).toBe('0 resources · 0 videos · 0 documents · 0 articles')
  })

  it('type tab counts are from every resource, not narrowed by filters', () => {
    expect(typeCounts(ROWS)).toEqual({ '': 4, video: 1, document: 1, article: 2 })
  })

  it('category options list each category in use with its count, A to Z', () => {
    expect(categoryOptions(ROWS)).toEqual([{ name: 'ZZ Skills', count: 2 }, { name: 'ZZ Support', count: 1 }])
  })

  it('the line under the list shows the real numbers and the order', () => {
    expect(showingLine(2, 4, 'newest')).toBe('Showing 2 of 4 resources · newest first')
    expect(showingLine(1, 1, 'oldest')).toBe('Showing 1 of 1 resource · oldest first')
  })
})

describe('status', () => {
  it('draft, scheduled (date ahead) or live, by Sri Lanka’s date string', () => {
    expect(resourceStatus({ status: 'draft', publication_date: '2026-01-01' }, '2026-12-09')).toBe('draft')
    expect(resourceStatus({ status: 'published', publication_date: '2026-12-10' }, '2026-12-09')).toBe('scheduled')
    expect(resourceStatus({ status: 'published', publication_date: '2026-12-09' }, '2026-12-09')).toBe('live')
  })

  it('the publication note never promises an Unpublish button', () => {
    expect(publicationNote('live', '2026-12-01')).toContain('Move to Draft')
    expect(publicationNote('scheduled', '2026-12-20')).toBe('Scheduled. Hidden until 20 Dec 2026, then live automatically.')
  })
})

describe('Length column: only stored data, never a guess', () => {
  it('a video shows its measured length, else Link or a dash', () => {
    expect(lengthLabel(row({ type: 'video', duration_seconds: 754 }))).toBe('12:34')
    expect(lengthLabel(row({ type: 'video', content_url: 'https://video.example.test/zz' }))).toBe('Link')
    expect(lengthLabel(row({ type: 'video', content_url: 'zz/clip.mp4' }))).toBe('—')
    expect(clock(3725)).toBe('1:02:05')
  })

  it('a document shows its file type, else Link', () => {
    expect(lengthLabel(row({ type: 'document', content_url: 'uploads/zz-handout.pdf' }))).toBe('PDF')
    expect(lengthLabel(row({ type: 'document', content_url: 'https://docs.example.test/zz' }))).toBe('Link')
    expect(fileExt('https://docs.example.test/zz.pdf')).toBeNull()
  })

  it('an article shows its estimated completion as entered, else Text or Link', () => {
    expect(lengthLabel(row({ type: 'article', estimated_completion: '5 min read' }))).toBe('5 min read')
    expect(lengthLabel(row({ type: 'article', has_text: true }))).toBe('Text')
    expect(lengthLabel(row({ type: 'article', content_url: 'https://read.example.test/zz' }))).toBe('Link')
  })
})
