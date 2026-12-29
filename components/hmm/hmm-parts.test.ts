// @vitest-environment jsdom
// Shared redesign parts (HMM-467): keyboard, focus and screen-reader behaviour.
import { createElement as h, useState } from 'react'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { SheetBody, SheetFooter, SheetSection, SideSheet } from './side-sheet'
import { ConfirmDialog } from './confirm-dialog'
import { TabBar, TabPanel, nextTabIndex } from './tab-bar'
import { FilterChips, ListToolbar, SEARCH_DELAY_MS, SegmentedFilter } from './list-toolbar'
import { EmptyState, ErrorState, LoadingState } from './list-states'
import { Figure, FigureCard, FigureRow, HmmPage, PageHeader } from './page-header'

// jsdom has no layout, so every element reports zero boxes; treat them all as on screen.
beforeAll(() => {
  HTMLElement.prototype.getClientRects = function () {
    return [{}] as unknown as DOMRectList
  }
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

const key = (k: string, shift = false) => fireEvent.keyDown(document.activeElement ?? document.body, { key: k, shiftKey: shift })

describe('nextTabIndex', () => {
  it('moves with the arrows and wraps at both ends', () => {
    expect(nextTabIndex('ArrowRight', 0, 3)).toBe(1)
    expect(nextTabIndex('ArrowRight', 2, 3)).toBe(0)
    expect(nextTabIndex('ArrowLeft', 0, 3)).toBe(2)
    expect(nextTabIndex('Home', 2, 3)).toBe(0)
    expect(nextTabIndex('End', 0, 3)).toBe(2)
  })
  it('ignores other keys and empty tab lists', () => {
    expect(nextTabIndex('Enter', 0, 3)).toBeNull()
    expect(nextTabIndex('ArrowRight', 0, 0)).toBeNull()
  })
})

describe('TabBar', () => {
  function Tabs({ onChange }: { onChange?: (id: string) => void }) {
    const [tab, setTab] = useState('upcoming')
    return h('div', null,
      h(TabBar, {
        label: 'Event lists',
        idBase: 'ev',
        tabs: [{ id: 'upcoming', label: 'Upcoming', count: 4 }, { id: 'past', label: 'Past', count: 0 }, { id: 'all', label: 'All' }],
        value: tab,
        onChange: (id: string) => { onChange?.(id); setTab(id) },
      }),
      h(TabPanel, { idBase: 'ev', value: tab, children: `panel ${tab}` }),
    )
  }

  it('is a named tab list with only the chosen tab in the Tab order, and shows counts', () => {
    render(h(Tabs))
    expect(screen.getByRole('tablist', { name: 'Event lists' })).toBeTruthy()
    const tabs = screen.getAllByRole('tab')
    expect(tabs.map(t => t.getAttribute('aria-selected'))).toEqual(['true', 'false', 'false'])
    expect(tabs.map(t => t.tabIndex)).toEqual([0, -1, -1])
    expect(tabs[0].textContent).toBe('Upcoming4')
    expect(tabs[1].textContent).toBe('Past0')
    expect(screen.getByRole('tabpanel', { name: /Upcoming/ }).textContent).toBe('panel upcoming')
  })

  it('arrow keys move focus and choose the tab; the panel follows', () => {
    const onChange = vi.fn()
    render(h(Tabs, { onChange }))
    const tabs = screen.getAllByRole('tab')
    tabs[0].focus()
    key('ArrowLeft')
    expect(document.activeElement).toBe(tabs[2])
    expect(onChange).toHaveBeenLastCalledWith('all')
    expect(screen.getByRole('tabpanel').getAttribute('aria-labelledby')).toBe(tabs[2].id)
    key('Home')
    expect(document.activeElement).toBe(tabs[0])
    expect(tabs[0].getAttribute('aria-selected')).toBe('true')
  })

  it('clicking the chosen tab again does nothing', () => {
    const onChange = vi.fn()
    render(h(Tabs, { onChange }))
    fireEvent.click(screen.getAllByRole('tab')[0])
    expect(onChange).not.toHaveBeenCalled()
  })
})

describe('SideSheet', () => {
  function Page({ onClose }: { onClose: () => void }) {
    const [open, setOpen] = useState(false)
    return h('main', null,
      h('button', { onClick: () => setOpen(true) }, 'Open sheet'),
      open && h(SideSheet, {
        title: 'Edit event', sub: 'ZZ test event', badge: 'ZE', onClose: () => { onClose(); setOpen(false) },
        children: [
          h(SheetBody, { key: 'b', children: h(SheetSection, { title: 'Details', children: h('label', null, 'Title', h('input', { name: 'title' })) }) }),
          h(SheetFooter, { key: 'f', hint: 'Saved for everyone.', children: h('button', null, 'Save') }),
        ],
      }),
    )
  }

  it('is a modal dialog named by its title, with a named section', () => {
    render(h(Page, { onClose: () => {} }))
    const opener = screen.getByText('Open sheet')
    opener.focus()
    fireEvent.click(opener)
    const dialog = screen.getByRole('dialog', { name: 'Edit event' })
    expect(dialog.getAttribute('aria-modal')).toBe('true')
    expect(dialog.contains(document.activeElement)).toBe(true)
    expect(screen.getByRole('region', { name: 'Details' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Close' })).toBeTruthy()
  })

  it('keeps Tab inside, closes on Escape and gives focus back to the opener', () => {
    const onClose = vi.fn()
    render(h(Page, { onClose }))
    const opener = screen.getByText('Open sheet')
    opener.focus()
    fireEvent.click(opener)
    const close = screen.getByRole('button', { name: 'Close' })
    const save = screen.getByRole('button', { name: 'Save' })
    save.focus()
    key('Tab')
    expect(document.activeElement).toBe(close)
    key('Tab', true)
    expect(document.activeElement).toBe(save)
    key('Escape')
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).toBe(opener)
  })

  it('the Close button closes it', () => {
    const onClose = vi.fn()
    render(h(Page, { onClose }))
    fireEvent.click(screen.getByText('Open sheet'))
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})

describe('ConfirmDialog', () => {
  const base = { title: 'Delete ZZ test event?', confirmLabel: 'Yes, delete', pendingLabel: 'Deleting…', tone: 'danger' as const }

  it('is a named, described alert dialog with focus on Cancel', () => {
    render(h(ConfirmDialog, { ...base, onConfirm: () => {}, onClose: () => {} }, 'Gatekeepers will no longer see it.'))
    const dialog = screen.getByRole('alertdialog', { name: 'Delete ZZ test event?' })
    expect(dialog.getAttribute('aria-modal')).toBe('true')
    expect(document.getElementById(dialog.getAttribute('aria-describedby')!)?.textContent).toBe('Gatekeepers will no longer see it.')
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Cancel' }))
  })

  it('Escape and Cancel close it without confirming', () => {
    const onClose = vi.fn()
    const onConfirm = vi.fn()
    render(h(ConfirmDialog, { ...base, onConfirm, onClose }))
    key('Escape')
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(onClose).toHaveBeenCalledTimes(2)
    expect(onConfirm).not.toHaveBeenCalled()
  })

  it('an error keeps it open, is announced, and puts focus back on the button', async () => {
    const onClose = vi.fn()
    render(h(ConfirmDialog, { ...base, onConfirm: async () => ({ error: 'This event has already started.' }), onClose }))
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Yes, delete' })) })
    expect(screen.getByRole('alert').textContent).toBe('This event has already started.')
    expect(onClose).not.toHaveBeenCalled()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Yes, delete' }))
  })

  it('a thrown error shows a general message', async () => {
    render(h(ConfirmDialog, { ...base, onConfirm: async () => { throw new Error('network') }, onClose: () => {} }))
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Yes, delete' })) })
    expect(screen.getByRole('alert').textContent).toBe('Something went wrong. Please try again.')
  })

  it('while saving, Escape does not close it; success calls onDone', async () => {
    let finish: () => void = () => {}
    const onClose = vi.fn()
    const onDone = vi.fn()
    render(h(ConfirmDialog, { ...base, onConfirm: () => new Promise<void>(r => { finish = r }), onClose, onDone }))
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Yes, delete' })) })
    expect(screen.getByRole('button', { name: 'Deleting…' })).toHaveProperty('disabled', true)
    key('Escape')
    expect(onClose).not.toHaveBeenCalled()
    await act(async () => { finish() })
    expect(onDone).toHaveBeenCalledTimes(1)
    expect(onClose).not.toHaveBeenCalled()
  })
})

describe('ListToolbar', () => {
  it('has a labelled search box and waits for typing to pause before searching', () => {
    vi.useFakeTimers()
    const onSearch = vi.fn()
    render(h(ListToolbar, { searchLabel: 'Search events', placeholder: 'Search by title', query: '', onSearch }))
    const box = screen.getByRole('searchbox', { name: 'Search events' })
    fireEvent.change(box, { target: { value: 'ZZ' } })
    fireEvent.change(box, { target: { value: ' ZZ test ' } })
    act(() => { vi.advanceTimersByTime(SEARCH_DELAY_MS - 1) })
    expect(onSearch).not.toHaveBeenCalled()
    act(() => { vi.advanceTimersByTime(1) })
    expect(onSearch).toHaveBeenCalledTimes(1)
    expect(onSearch).toHaveBeenCalledWith('ZZ test')
  })

  it('shows a search changed from outside (e.g. Clear all)', () => {
    const view = render(h(ListToolbar, { searchLabel: 'Search events', query: 'ZZ', onSearch: () => {} }))
    const box = screen.getByRole('searchbox') as HTMLInputElement
    expect(box.value).toBe('ZZ')
    view.rerender(h(ListToolbar, { searchLabel: 'Search events', query: '', onSearch: () => {} }))
    expect(box.value).toBe('')
  })
})

describe('SegmentedFilter', () => {
  it('marks the chosen option as pressed and reports a change', () => {
    const onChange = vi.fn()
    render(h(SegmentedFilter, { label: 'Status', value: 'all', onChange, options: [{ value: 'all', label: 'All' }, { value: 'active', label: 'Active' }] }))
    expect(screen.getByRole('group', { name: 'Status' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'All' }).getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(screen.getByRole('button', { name: 'All' }))
    expect(onChange).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Active' }))
    expect(onChange).toHaveBeenCalledWith('active')
  })
})

describe('FilterChips', () => {
  it('shows nothing when no filter is in use', () => {
    const { container } = render(h(FilterChips, { chips: [], onClearAll: () => {} }))
    expect(container.innerHTML).toBe('')
  })

  it('each chip removes its filter; Clear all removes every one', () => {
    const removeType = vi.fn()
    const clear = vi.fn()
    render(h(FilterChips, { chips: [{ key: 'type', label: 'Training', onRemove: removeType }, { key: 'q', label: '“ZZ”', onRemove: () => {} }], onClearAll: clear }))
    fireEvent.click(screen.getByRole('button', { name: 'Remove filter Training' }))
    expect(removeType).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('button', { name: 'Clear all' }))
    expect(clear).toHaveBeenCalledTimes(1)
  })
})

describe('List states', () => {
  it('empty state shows the title, help and action', () => {
    render(h(EmptyState, { title: 'No events match your filters', text: 'Try a different name.', action: h('button', null, 'Clear filters') }))
    expect(screen.getByText('No events match your filters')).toBeTruthy()
    expect(screen.getByText('Try a different name.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Clear filters' })).toBeTruthy()
  })

  it('loading state is a polite status with one spoken label', () => {
    render(h(LoadingState, { label: 'Loading events…', rows: 3 }))
    const status = screen.getByRole('status')
    expect(status.getAttribute('aria-live')).toBe('polite')
    expect(status.textContent).toBe('Loading events…')
    expect(status.querySelectorAll('[aria-hidden="true"]')).toHaveLength(3)
  })

  it('error state is an alert with an optional Try again', () => {
    const retry = vi.fn()
    const view = render(h(ErrorState, { onRetry: retry }))
    expect(screen.getByRole('alert').textContent).toContain('couldn’t load this list')
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(retry).toHaveBeenCalledTimes(1)
    view.rerender(h(ErrorState, {}))
    expect(screen.queryByRole('button')).toBeNull()
  })
})

describe('Page header', () => {
  it('marks the page as redesigned and has one h1, intro and actions', () => {
    const { container } = render(h(HmmPage, null,
      h(PageHeader, { section: 'Outreach', title: 'Events', intro: 'Every event in the network.', actions: h('button', null, 'New event') }),
      h(FigureRow, {
        label: 'Event figures',
        children: h(FigureCard, { icon: h('path', { d: 'M0 0' }), label: 'This month', children: h(Figure, { value: 12, unit: 'events' }) }),
      }),
    ))
    expect(container.querySelector('[data-hmm-page]')).toBeTruthy()
    expect(screen.getAllByRole('heading', { level: 1 }).map(e => e.textContent)).toEqual(['Events'])
    expect(screen.getByRole('heading', { level: 2, name: 'This month' })).toBeTruthy()
    expect(screen.getByRole('region', { name: 'Event figures' }).textContent).toContain('12events')
    expect(screen.getByRole('button', { name: 'New event' })).toBeTruthy()
  })
})
