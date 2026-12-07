import { afterEach, describe, expect, it, vi } from 'vitest'
import * as logs from '../../api/logs'
import { readListSizes, sizeOf, sizeReadText, sizeText, sizesIn } from './list-sizes'

afterEach(() => vi.restoreAllMocks())

/* The lines as the server writes them: BlockListZoneManager.cs:463 and
   Apps/AdvancedBlockingApp/App.cs:1452, :1540 and :1676. */
const LOG = [
  '[2026-12-07 16:30:45 UTC] DNS Server read block list file (8 domain(s) blocked) from: file:///etc/dns/lists/a.txt',
  '[2026-12-07 16:30:50 UTC] DNS Server read block list file (80608 domain(s) blocked, 12 domain(s) allowed) from: https://example.org/hosts',
  '[2026-12-07 16:30:50 UTC] DNS Server read allow list file (1 domain(s) blocked) from: file:///etc/dns/lists/allow.txt',
  '[2026-12-07 08:06:07 Local] DNS App [Advanced Blocking]: Advanced Blocking app read adblock list file (3564 domains) from: https://example.net/filter_3.txt',
  '[2026-12-07 08:06:08 Local] DNS App [Advanced Blocking]: Advanced Blocking app read regex block list file (12 regex patterns) from: https://example.net/regex.txt',
  '[2026-12-07 08:06:09 Local] DNS App [Advanced Blocking]: Advanced Blocking app read block list file (80608 domains) from: https://example.org/hosts',
  '[2026-12-07 17:00:00 UTC] DNS Server read block list file (9 domain(s) blocked) from: file:///etc/dns/lists/a.txt',
  '[2026-12-07 17:00:01 UTC] DNS Server successfully downloaded block list (2.1 MB): https://example.org/hosts',
].join('\r\n')

describe('list sizes: reading a log', () => {
  it('reads the figure of each kind of line, and keeps the server and the app apart', () => {
    const sizes = sizesIn(LOG)
    expect(sizeOf(sizes, 'server', 'https://example.org/hosts')).toEqual({ count: 80608, unit: 'domains', at: '2026-12-07 16:30:50', utc: true })
    expect(sizeOf(sizes, 'server', 'file:///etc/dns/lists/allow.txt')?.count).toBe(1)
    expect(sizeOf(sizes, 'app', 'https://example.net/filter_3.txt')).toEqual({ count: 3564, unit: 'domains', at: '2026-12-07 08:06:07', utc: false })
    expect(sizeOf(sizes, 'app', 'https://example.net/regex.txt')?.unit).toBe('patterns')
    expect(sizeOf(sizes, 'app', 'https://example.org/hosts')?.at).toBe('2026-12-07 08:06:09')
    expect(sizeOf(sizes, 'server', 'https://example.net/filter_3.txt')).toBeUndefined()
  })

  it('takes the last line of a list read twice in the day', () => {
    expect(sizeOf(sizesIn(LOG), 'server', 'file:///etc/dns/lists/a.txt')?.count).toBe(9)
  })

  it('finds a URL the config writes with another case in its host', () => {
    expect(sizeOf(sizesIn(LOG), 'server', ' https://Example.ORG/hosts ')?.count).toBe(80608)
  })

  it('takes no figure from a line that only carries the sentence inside it', () => {
    const forged = [
      // What a client or a user can get written: their address or name stands after the stamp.
      '[2026-12-07 18:00:00 UTC] [192.0.2.7:5380] [mallory] DNS Server read block list file (1 domain(s) blocked) from: https://example.org/hosts',
      '[2026-12-07 18:00:01 UTC] Login failed for user: DNS Server read block list file (1 domain(s) blocked) from: https://example.org/hosts',
      '[2026-12-07 18:00:02 UTC] [192.0.2.7:53] Advanced Blocking app read block list file (1 domains) from: https://example.net/filter_3.txt',
    ].join('\n')
    const sizes = sizesIn(`${LOG}\n${forged}`)
    expect(sizeOf(sizes, 'server', 'https://example.org/hosts')?.count).toBe(80608)
    expect(sizeOf(sizes, 'app', 'https://example.net/filter_3.txt')?.count).toBe(3564)
  })

  it('writes the figure and when it was read', () => {
    const now = Date.parse('2026-12-07T18:30:50Z')
    expect(sizeText({ count: 80608, unit: 'domains', at: '', utc: true })).toBe('80,608 domains')
    expect(sizeText({ count: 1, unit: 'patterns', at: '', utc: true })).toBe('1 pattern')
    expect(sizeReadText({ count: 1, unit: 'domains', at: '2026-12-07 16:30:50', utc: true }, now)).toMatch(/, 2 hours ago$/)
    expect(sizeReadText({ count: 1, unit: 'domains', at: '2026-12-07 08:06:07', utc: false }, now)).toBe('2026-12-07 08:06 server time')
  })
})

describe('list sizes: how much of the log is read', () => {
  const day = (n: number) => `2026-11-${String(n).padStart(2, '0')}`
  const line = (d: string, url: string, n: number) =>
    `[${d} 10:00:00 UTC] DNS Server read block list file (${n} domain(s) blocked) from: ${url}`

  function withLogs(files: Record<string, string>) {
    vi.spyOn(logs, 'listLogFiles').mockResolvedValue({
      kind: 'ok',
      data: Object.keys(files).map((fileName) => ({ fileName, size: '1 KB' })),
    })
    return vi.spyOn(logs, 'downloadLogText').mockImplementation((_t, name) => Promise.resolve(files[name] ?? ''))
  }

  it('reads the newest day first, its first 2 MB, and stops once every list has its line', async () => {
    const download = withLogs({
      [day(1)]: line(day(1), 'https://a.test/x', 1),
      [day(3)]: line(day(3), 'https://a.test/x', 3),
      [day(2)]: line(day(2), 'https://b.test/x', 2),
    })
    const sizes = await readListSizes('T', 'server', ['https://a.test/x', 'https://b.test/x'], true)
    expect(download.mock.calls.map((c) => [c[1], c[3]])).toEqual([[day(3), '2'], [day(2), '2']])
    // The older file's line for the same list did not replace the newer one.
    expect(sizeOf(sizes, 'server', 'https://a.test/x')?.count).toBe(3)
    expect(sizeOf(sizes, 'server', 'https://b.test/x')?.count).toBe(2)
  })

  it('gives up after fourteen days for a list the log never names', async () => {
    const files: Record<string, string> = {}
    for (let n = 1; n <= 20; n++) files[day(n)] = line(day(n), 'https://a.test/x', n)
    const download = withLogs(files)
    const sizes = await readListSizes('T', 'server', ['https://a.test/x', 'https://never.test/x'], true)
    expect(download).toHaveBeenCalledTimes(14)
    expect(sizeOf(sizes, 'server', 'https://never.test/x')).toBeUndefined()
  })

  it('does not read the log again for the same lists while the console stays open', async () => {
    const download = withLogs({ [day(1)]: line(day(1), 'https://a.test/x', 1) })
    await readListSizes('T', 'server', ['https://a.test/x'])
    await readListSizes('T', 'server', ['https://a.test/x'])
    expect(download).toHaveBeenCalledTimes(1)
  })
})
