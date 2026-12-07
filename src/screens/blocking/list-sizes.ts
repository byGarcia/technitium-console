import { createContext, useEffect, useRef, useState } from 'react'
import { downloadLogText, listLogFiles } from '../../api/logs'
import { keep, recall } from '../../app/while-open'
import { fromNow, minuteStamp } from '../../lib/dates'

/*
How many domains each list holds, read from the server's log (deviation 57, asked
for in #45). OURS: upstream's console shows no figure per list.

No endpoint answers it. `dashboard/stats/get` gives one total for all the lists
(`blockListZones`), and an app has no API of its own. The only place the figure is
written is the server's log, one line each time a list is READ:

  [2026-12-07 16:30:50 UTC] DNS Server read block list file (80608 domain(s) blocked) from: <url>
      BlockListZoneManager.cs:463; `allow` for an allow list, and `, N domain(s)
      allowed` before the bracket closes when the list carries exceptions.
  [2026-12-07 08:06:07 Local] DNS App [Advanced Blocking]: Advanced Blocking app read adblock list file (3564 domains) from: <url>
      Apps/AdvancedBlockingApp/App.cs:1452 (`allow` / `block` list file, `domains`),
      :1540 (`regex allow` / `regex block`, `regex patterns`), :1676 (`adblock`).

The stamp is `UTC` or `Local` as Settings > Logging has it (LogManager.cs:602-614);
`Local` is the server's clock and carries no offset.

What that source allows, and what it does not:

  · A list is read when the server starts and when its file changes at the origin
    (App.cs:1266-1319), not at every update check. A list that has not changed for
    two weeks has its line two weeks back.
  · `logs/download` answers a day's file whole or its first N MB
    (LogManager.cs:677-680): no search and no tail.

So the read is bounded and its result is partial BY DESIGN: the newest files first,
at most FILES of them, the first FILE_MB of each and TOTAL_MB in all, stopping as
soon as every list asked for has its line. A list with no line in what was read has
no figure, and the screen draws none for it. The figure is never drawn without the
time it was read at, so one from last week does not pass for today's.

It is free text, not an API: if a release words the line differently, nothing
matches and no figure is drawn. That is the failure it is built to have.

It needs `Logs.View` and the server's logging switched on. Without either, nothing
is drawn and nothing is said: the screen is the one it was.
*/

export type ListSource = 'server' | 'app'

export interface ListSize {
  count: number
  /** `patterns` for a regex list of the app; `domains` for everything else. */
  unit: 'domains' | 'patterns'
  /** The line's own stamp, `YYYY-MM-DD HH:mm:ss`. */
  at: string
  /** False when the stamp is the server's local clock. */
  utc: boolean
}

export type ListSizes = Map<string, ListSize>

const FILES = 14
const FILE_MB = 2
const TOTAL_MB = 8
/** How long a read answers for the lists it looked for, while the console stays open. */
const FRESH_MS = 5 * 60 * 1000

/*
The two lines WHOLE, from the stamp to the URL, and nothing else. The log also holds
text that others choose: a line that carries a client's address, a user name or a
queried domain has them between the stamp and the message, so a pattern that let
anything stand there would let whoever can get a sentence written to the log put a
figure on this screen. A server's line starts at `DNS Server`; an app's has the
prefix the server gives every app, `DNS App [<the name it was installed under>]: `
(InternalDnsServer.cs:83), which only an administrator chooses.
*/
const STAMP = String.raw`^\[(\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}) (UTC|Local)\] `
const SERVER_LINE = new RegExp(
  STAMP + String.raw`DNS Server read (?:allow|block) list file \((\d+) domain\(s\) blocked(?:, \d+ domain\(s\) allowed)?\) from: (\S+)$`,
)
const APP_LINE = new RegExp(
  STAMP +
    String.raw`DNS App \[[^\]]*\]: Advanced Blocking app read (?:(?:allow|block)|regex (?:allow|block)|adblock) list file \((\d+) (domains|regex patterns)\) from: (\S+)$`,
)

/*
The URL as both sides write it. The log has .NET's `AbsoluteUri`, which lower-cases
the host and adds the path's slash; the config has what was typed. `URL` does the
same to both. What it cannot read is compared as it is.
*/
export function sameUrl(url: string): string {
  const typed = url.trim()
  try {
    return new URL(typed).href
  } catch {
    return typed
  }
}

const keyOf = (source: ListSource, url: string) => `${source} ${sameUrl(url)}`

/** Every list's last line in one log file's text. A later line replaces an earlier one. */
export function sizesIn(text: string): ListSizes {
  const found: ListSizes = new Map()
  for (const raw of text.split('\n')) {
    if (!raw.includes(' list file (')) continue
    const line = raw.trimEnd()
    const server = SERVER_LINE.exec(line)
    if (server != null) {
      const [, at, zone, count, url] = server
      found.set(keyOf('server', url), { count: Number(count), unit: 'domains', at, utc: zone === 'UTC' })
      continue
    }
    const app = APP_LINE.exec(line)
    if (app == null) continue
    const [, at, zone, count, what, url] = app
    found.set(keyOf('app', url), {
      count: Number(count),
      unit: what === 'regex patterns' ? 'patterns' : 'domains',
      at,
      utc: zone === 'UTC',
    })
  }
  return found
}

interface Kept {
  when: number
  looked: Set<string>
  found: ListSizes
}

const KEPT = 'listSizes'

/**
 * The size of each of `urls`, for those the recent log has a line for.
 * `again` reads the log anew: after a Save or an Update Now the lists were read.
 */
export async function readListSizes(
  token: string | null,
  source: ListSource,
  urls: string[],
  again = false,
): Promise<ListSizes> {
  const wanted = [...new Set(urls.map((u) => keyOf(source, u)))]
  if (wanted.length === 0) return new Map()

  const kept = recall<Kept>(KEPT)
  if (!again && kept != null && Date.now() - kept.when < FRESH_MS && wanted.every((k) => kept.looked.has(k))) {
    return kept.found
  }

  const found: ListSizes = new Map()
  const files = await listLogFiles(token)
  if (files.kind === 'ok') {
    // Named by their day, so the newest is the last by name.
    const days = files.data
      .map((f) => f.fileName)
      .filter((n) => /^\d{4}-\d{2}-\d{2}$/.test(n))
      .sort()
      .reverse()
      .slice(0, FILES)
    let left = TOTAL_MB * 1024 * 1024
    for (const day of days) {
      if (left <= 0 || wanted.every((k) => found.has(k))) break
      const text = await downloadLogText(token, day, '', String(FILE_MB))
      if (text == null) break
      left -= text.length
      // An older file never replaces what a newer one said.
      for (const [k, size] of sizesIn(text)) if (!found.has(k)) found.set(k, size)
    }
  }

  // Both sources share the store: what the other screen found stays.
  const before = kept != null && !again ? kept : null
  const all: ListSizes = new Map([...(before?.found ?? []), ...found])
  keep(KEPT, { when: Date.now(), looked: new Set([...(before?.looked ?? []), ...wanted]), found: all } satisfies Kept)
  return all
}

/** For a screen whose rows are several components down from where the sizes are read. */
export const ListSizesContext = createContext<ListSizes>(new Map())

/**
 * The sizes for a screen: read when it is drawn and again each time `again`
 * changes. `can` is false without `Logs.View`: nothing is asked then.
 */
export function useListSizes(
  token: string | null,
  source: ListSource,
  urls: string[],
  can: boolean,
  again = 0,
): ListSizes {
  const [sizes, setSizes] = useState<ListSizes>(() => new Map())
  const asked = [...new Set(urls)].sort().join('\n')
  const first = useRef(again)
  useEffect(() => {
    if (!can || asked === '') return
    let live = true
    void readListSizes(token, source, asked.split('\n'), again !== first.current).then((s) => {
      if (live) setSizes(s)
    })
    return () => {
      live = false
    }
  }, [token, source, asked, can, again])
  return sizes
}

/** The size of one list among those read. */
export function sizeOf(sizes: ListSizes, source: ListSource, url: string | null | undefined): ListSize | undefined {
  return url == null ? undefined : sizes.get(keyOf(source, url))
}

/** `80,608 domains`, `1 domain`, `12 patterns`. */
export function sizeText(size: ListSize): string {
  const one = size.unit === 'domains' ? 'domain' : 'pattern'
  return `${size.count.toLocaleString('en-US')} ${size.count === 1 ? one : size.unit}`
}

/**
 * When the server read it: the console's own date and its age for a UTC stamp;
 * the stamp as the log wrote it, said to be the server's, for a local one.
 */
export function sizeReadText(size: ListSize, now: number = Date.now()): string {
  if (!size.utc) return `${size.at.slice(0, 16)} server time`
  const iso = `${size.at.replace(' ', 'T')}Z`
  return `${minuteStamp(iso)}, ${fromNow(iso, now)}`
}
