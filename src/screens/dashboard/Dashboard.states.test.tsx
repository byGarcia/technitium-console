/*
The Dashboard's states, by REGION, and above all that a failure does not disguise
itself as empty.

It is the design rule that weighs most on this screen (dashed = empty, solid =
error), and not for aesthetics: a
failure drawn as "No queries for this period." tells whoever administers a DNS
that their server is receiving no traffic. `Dashboard.tsx` already denounced it
("the screen was answering falsely about the one thing people come here to look
at") and had only fixed it for the eleven cards, which show the empty-value dash; the panels went
on lying.
*/
import { describe, expect, it, vi, afterEach, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Dashboard } from './Dashboard'
import * as api from '../../api/dashboard'
import { quietHours } from '../../test/quiet-hours'
import { SlotProvider } from '../../app/ChromeSlot'

/* The week by hour asks on its own; answered quiet, it adds no failure here. */
beforeEach(() => {
  vi.spyOn(api, 'getHours').mockImplementation(quietHours)
})

afterEach(() => vi.restoreAllMocks())

const EMPTY = {
  stats: {
    totalQueries: 0, totalNoError: 0, totalServerFailure: 0, totalNxDomain: 0,
    totalRefused: 0, totalAuthoritative: 0, totalRecursive: 0, totalCached: 0,
    totalBlocked: 0, totalDropped: 0, totalClients: 0,
    zones: 0, cachedEntries: 0, allowedZones: 0, blockedZones: 0,
    allowListZones: 0, blockListZones: 0,
  },
  mainChartData: { labels: ['a'], datasets: [{ label: 'Total', data: [0] }] },
  queryResponseChartData: { labels: ['a'], datasets: [{ label: '', data: [0] }] },
  queryTypeChartData: { labels: ['a'], datasets: [{ label: '', data: [0] }] },
  protocolTypeChartData: { labels: ['a'], datasets: [{ label: '', data: [0] }] },
  topClients: [], topDomains: [], topBlockedDomains: [],
}

describe('a server with no traffic', () => {
  it('it draws real zeros, not dashes', async () => {
    vi.spyOn(api, 'getDashboardStats').mockResolvedValue({ kind: 'ok', data: EMPTY } as never)
    render(<Dashboard token="t" />)

    /* Zero is a real datum: `0` is drawn. */
    const metrics = await screen.findByTestId('metrics')
    expect(metrics).toHaveTextContent('0')
    expect(metrics).not.toHaveTextContent('—')
  })

  it('and its regions say there is no data, not that it failed', async () => {
    vi.spyOn(api, 'getDashboardStats').mockResolvedValue({ kind: 'ok', data: EMPTY } as never)
    render(<Dashboard token="t" />)

    expect(await screen.findByText('No queries for this period.')).toBeInTheDocument()
    expect(screen.queryByText(/Could not load/)).not.toBeInTheDocument()
  })
})

describe('when the request fails', () => {
  const failLoad = () =>
    vi.spyOn(api, 'getDashboardStats').mockResolvedValue({ kind: 'error', message: 'boom' } as never)

  /* The one that matters: it must NOT say the same as a quiet server. */
  it('the regions do NOT say "no queries for this period"', async () => {
    failLoad()
    render(<Dashboard token="t" />)

    await screen.findAllByText(/Could not load/)
    expect(screen.queryByText('No queries for this period.')).not.toBeInTheDocument()
    expect(screen.queryByText('No data for this period.')).not.toBeInTheDocument()
  })

  it('the eleven cards go to a dash and not to zero', async () => {
    failLoad()
    render(<Dashboard token="t" />)

    await screen.findAllByText(/Could not load/)
    const metrics = screen.getByTestId('metrics')
    expect(metrics).toHaveTextContent('—')
    expect(metrics).not.toHaveTextContent(/\b0\b/)
  })

  /* The detail goes ONCE, at the top, not repeated per panel. */
  it('the screen notice appears only once', async () => {
    failLoad()
    render(<Dashboard token="t" />)

    await screen.findAllByText(/Could not load/)
    expect(screen.getAllByRole('alert')).toHaveLength(1)
  })

  it('and when data comes back, the failure goes away', async () => {
    vi.spyOn(api, 'getDashboardStats')
      .mockResolvedValueOnce({ kind: 'error', message: 'boom' } as never)
      .mockResolvedValue({ kind: 'ok', data: EMPTY } as never)
    const { rerender } = render(<Dashboard token="t" />)
    await screen.findAllByText(/Could not load/)

    rerender(<Dashboard token="t2" />)

    await vi.waitFor(() => {
      expect(screen.queryByText(/Could not load/)).not.toBeInTheDocument()
    })
    expect(screen.getByText('No queries for this period.')).toBeInTheDocument()
  })
})

/*
The custom range: one message at a time, next to its field, and on pressing `Show`.

Three different things, and all three can be lost separately:

  · **next to its field** is a design rule ("and never in two places at
    once"); until now it came out in the notice at the top, half a screen from the
    field;
  · **one at a time and in order** is what `whatIsMissing` does: it returns the
    start one, and only when that is filled in, the end one;
  · **on pressing `Show`** and not before: a form that opens already in red blames
    the user for something they have not had the chance to do.
*/
describe('the custom range', () => {
  const openIt = async (user: ReturnType<typeof userEvent.setup>) => {
    vi.spyOn(api, 'getDashboardStats').mockResolvedValue({ kind: 'ok', data: EMPTY } as never)
    render(<Dashboard token="t" />)
    await user.click(await screen.findByRole('button', { name: 'Custom' }))
  }

  it('on opening it there is no error', async () => {
    const user = userEvent.setup()
    await openIt(user)

    expect(screen.getByLabelText(/Start/)).toBeInTheDocument()
    expect(screen.queryByText(/Please select/)).not.toBeInTheDocument()
  })

  it('with no dates, pressing Show shows ONLY the start one', async () => {
    const user = userEvent.setup()
    await openIt(user)
    await user.click(screen.getByRole('button', { name: 'Show' }))

    expect(screen.getByText('Please select a start date.')).toBeInTheDocument()
    expect(screen.queryByText('Please select an end date.')).not.toBeInTheDocument()
  })

  it('with the start filled in, then the end one appears', async () => {
    const user = userEvent.setup()
    await openIt(user)
    await user.type(screen.getByLabelText(/Start/), '2026-09-01')
    await user.click(screen.getByRole('button', { name: 'Show' }))

    expect(screen.getByText('Please select an end date.')).toBeInTheDocument()
    expect(screen.queryByText('Please select a start date.')).not.toBeInTheDocument()
  })

  /* Next to its field: the message lives INSIDE the label that causes it. */
  it('the message goes inside the field that causes it, not in the notice above', async () => {
    const user = userEvent.setup()
    await openIt(user)
    await user.click(screen.getByRole('button', { name: 'Show' }))

    const field = screen.getByLabelText(/Start/).closest('label')!
    expect(field).toHaveTextContent('Please select a start date.')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})

/*
main.js:631-652: choosing Custom focuses the date that is missing, or reloads at
once when both are already there; and a refresh with a date missing (a node
change, refreshDashboard) says which one.
*/
/* For #46: upstream's period radio and date fields stay as they were while another
   tab is open (`main.js:268`, `:631-646`). Here the page is unmounted meanwhile. */
describe('Dashboard: the period it was left on', () => {
  it('coming back from another section asks for the period that was chosen', async () => {
    const user = userEvent.setup()
    const spy = vi.spyOn(api, 'getDashboardStats').mockResolvedValue({ kind: 'ok', data: EMPTY } as never)
    const page = render(<Dashboard token="t" />)
    await user.click(await screen.findByRole('button', { name: 'Last Week' }))
    page.unmount()
    spy.mockClear()

    render(<Dashboard token="t" />)
    expect(await screen.findByRole('button', { name: 'Last Week' })).toHaveAttribute('aria-pressed', 'true')
    expect(spy.mock.calls[0][1]).toBe('LastWeek')
  })

  it('a custom range comes back with its two dates and is asked for again', async () => {
    const user = userEvent.setup()
    const spy = vi.spyOn(api, 'getDashboardStats').mockResolvedValue({ kind: 'ok', data: EMPTY } as never)
    const page = render(<Dashboard token="t" />)
    await user.click(await screen.findByRole('button', { name: 'Custom' }))
    await user.type(screen.getByLabelText(/Start/), '2026-09-01')
    await user.type(screen.getByLabelText(/End/), '2026-09-03')
    await user.click(screen.getByRole('button', { name: 'Show' }))
    await vi.waitFor(() => expect(spy.mock.calls.some((c) => c[1] === 'Custom')).toBe(true))
    const asked = spy.mock.calls.find((c) => c[1] === 'Custom')![2]
    page.unmount()
    spy.mockClear()

    render(<Dashboard token="t" />)
    expect(await screen.findByLabelText(/Start/)).toHaveValue('2026-09-01')
    expect(screen.getByLabelText(/End/)).toHaveValue('2026-09-03')
    expect(spy.mock.calls[0].slice(1, 3)).toEqual(['Custom', asked])
  })
})

describe('Dashboard: Custom without pressing Show', () => {
  it('choosing it focuses the start date when it is empty', async () => {
    const user = userEvent.setup()
    vi.spyOn(api, 'getDashboardStats').mockResolvedValue({ kind: 'ok', data: EMPTY } as never)
    render(<Dashboard token="t" />)
    await user.click(await screen.findByRole('button', { name: 'Custom' }))
    expect(screen.getByLabelText(/Start/)).toHaveFocus()
  })

  it('with both dates already filled, choosing it again reloads at once', async () => {
    const user = userEvent.setup()
    const spy = vi.spyOn(api, 'getDashboardStats').mockResolvedValue({ kind: 'ok', data: EMPTY } as never)
    render(<Dashboard token="t" />)
    await user.click(await screen.findByRole('button', { name: 'Custom' }))
    await user.type(screen.getByLabelText(/Start/), '2026-09-01')
    await user.type(screen.getByLabelText(/End/), '2026-09-03')
    await user.click(screen.getByRole('button', { name: 'Last Day' }))
    spy.mockClear()

    await user.click(screen.getByRole('button', { name: 'Custom' }))
    await vi.waitFor(() => expect(spy).toHaveBeenCalled())
    expect(spy.mock.calls[0][1]).toBe('Custom')
    expect(spy.mock.calls[0][2]).toBeDefined()
  })

  it('a node change with a date missing says which one', async () => {
    const user = userEvent.setup()
    vi.spyOn(api, 'getDashboardStats').mockResolvedValue({ kind: 'ok', data: EMPTY } as never)
    const nodes = [
      { name: 'a.example', type: 'Primary' },
      { name: 'b.example', type: 'Secondary' },
    ]
    render(
      <SlotProvider>
        {(ref) => (
          <>
            <div ref={ref} />
            <Dashboard token="t" nodes={nodes} clusterInitialised />
          </>
        )}
      </SlotProvider>,
    )
    await user.click(await screen.findByRole('button', { name: 'Custom' }))
    await user.click(await screen.findByRole('combobox'))
    await user.click(screen.getByRole('option', { name: 'b.example (secondary)' }))
    expect(screen.getByText('Please select a start date.')).toBeInTheDocument()
  })
})
