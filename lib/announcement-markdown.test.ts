import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { createElement } from 'react'
import { announcementPlainText, parseAnnouncement, parseInline } from './announcement-markdown'
import { AnnouncementBody } from '@/components/hmm/announcement-body'

const html = (body: string) => renderToStaticMarkup(createElement(AnnouncementBody, { body }))

describe('announcement formatting (HMM-562)', () => {
  it('bold, italic and links from the editor buttons', () => {
    expect(html('Hello **Club A** and _all_ of you, see [the guide](https://example.org/g).'))
      .toContain('Hello <strong class="font-semibold">Club A</strong> and <em>all</em> of you, see <a href="https://example.org/g" target="_blank" rel="noopener noreferrer"')
  })
  it('bullet and numbered lists, paragraphs and line breaks', () => {
    const out = html('Intro line\nsecond line\n\n- one\n- two\n\n1. first\n2. second')
    expect(out).toContain('<p class="m-0">Intro line<br/>second line</p>')
    expect(out).toContain('<ul class="m-0 list-disc pl-5"><li>one</li><li>two</li></ul>')
    expect(out).toContain('<ol class="m-0 list-decimal pl-5"><li>first</li><li>second</li></ol>')
  })
  it('never renders HTML from the message, and only http(s)/mailto become links', () => {
    const out = html('<img src=x onerror=alert(1)> [x](javascript:alert(1)) [m](mailto:a@example.org)')
    expect(out).not.toContain('<img')
    expect(out).toContain('&lt;img')
    expect(out).not.toContain('href="javascript')
    expect(out).toContain('[x](javascript:alert(1))')
    expect(out).toContain('href="mailto:a@example.org"')
  })
  it('underscores inside words or file names are left alone', () => {
    expect(parseInline('see file_name_v2.pdf')).toEqual([{ kind: 'text', text: 'see file_name_v2.pdf' }])
  })
  it('list previews show the text without marks', () => {
    expect(announcementPlainText('**Bold** start\n- item _one_\n[link](https://x.org)')).toBe('Bold start item one link')
  })
  it('plain messages are unchanged', () => {
    expect(parseAnnouncement('Just text')).toEqual([{ kind: 'paragraph', lines: [[{ kind: 'text', text: 'Just text' }]] }])
  })
})
