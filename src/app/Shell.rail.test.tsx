import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Shell, type ShellSession } from './Shell'
import * as client from '../api/client'
import { forgetRoot } from './route'
import { SIDEBAR_KEY } from './sidebar'

/* The sidebar collapsed to its rail (#53): kept by the browser, and every screen still reachable. */

const SESSION: ShellSession = {
  token: 't',
  displayName: 'Administrator',
  username: 'admin',
  type: 'Local',
  info: { version: '15.6.1', uptimestamp: '2026-11-06T00:00:00Z', dnsServerDomain: 'ns1.test' },
}

function served(path: string, route: string) {
  window.history.replaceState(null, '', path)
  document.head.querySelector('meta[name="route"]')?.remove()
  const meta = document.createElement('meta')
  meta.name = 'route'
  meta.content = route
  document.head.append(meta)
  forgetRoot()
}

function width(narrow: boolean) {
  const matchMedia = (media: string) => ({
    matches: narrow && media.includes('max-width: 900px'),
    media,
    addEventListener: () => {},
    removeEventListener: () => {},
  })
  Object.defineProperty(window, 'matchMedia', { value: matchMedia, configurable: true, writable: true })
}

afterEach(() => {
  vi.restoreAllMocks()
  localStorage.clear()
  delete (window as { matchMedia?: unknown }).matchMedia
  document.head.querySelector('meta[name="route"]')?.remove()
  forgetRoot()
})

function setup({ narrow = false } = {}) {
  served('/about/', 'about')
  width(narrow)
  vi.spyOn(client, 'apiRequest').mockImplementation(async () => ({ kind: 'ok', data: { status: 'ok', response: {} } }) as never)
  return render(<Shell session={SESSION} onLogout={() => {}} />)
}

const nav = () => screen.getByRole('navigation', { name: 'Sections' })

describe('the collapsed sidebar', () => {
  it('stays collapsed after a reload, with every entry still named', async () => {
    const first = setup()
    await userEvent.click(screen.getByRole('button', { name: 'Collapse sidebar' }))
    expect(localStorage.getItem(SIDEBAR_KEY)).toBe('true')
    first.unmount()

    setup()
    expect(screen.getByRole('button', { name: 'Expand sidebar' })).toBeInTheDocument()
    expect(within(nav()).getByRole('link', { name: 'Zones' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Expand sidebar' }))
    expect(localStorage.getItem(SIDEBAR_KEY)).toBeNull()
  })

  it("reaches a section's sub-sections from its entry, by keyboard", async () => {
    localStorage.setItem(SIDEBAR_KEY, 'true')
    setup()
    expect(within(nav()).queryByRole('link', { name: 'Rules' })).toBeNull()
    act(() => within(nav()).getByRole('link', { name: 'Blocking' }).focus())
    await userEvent.tab()
    expect(document.activeElement).toHaveTextContent('Overview')
    await userEvent.tab()
    expect(document.activeElement).toHaveTextContent('Rules')
    await userEvent.keyboard('{Enter}')
    expect(window.location.pathname).toBe('/blocking/rules/')
  })

  it('shuts the panel on Escape and gives the focus back to the entry', async () => {
    localStorage.setItem(SIDEBAR_KEY, 'true')
    setup()
    const blocking = within(nav()).getByRole('link', { name: 'Blocking' })
    act(() => blocking.focus())
    expect(within(nav()).getByRole('link', { name: 'Rules' })).toBeInTheDocument()
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' })
    expect(within(nav()).queryByRole('link', { name: 'Rules' })).toBeNull()
    expect(document.activeElement).toBe(blocking)
  })

  it('does not apply on a narrow screen, where the sidebar is the drawer', () => {
    localStorage.setItem(SIDEBAR_KEY, 'true')
    setup({ narrow: true })
    expect(screen.queryByRole('button', { name: /sidebar/ })).toBeNull()
    expect(document.querySelector('[data-rail="true"]')).toBeNull()
  })
})
