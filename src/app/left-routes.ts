import { appRoot } from './base'
import { keep, recall } from './while-open'

/*
Where each section was left, so the sidebar opens it there again (for #46).

Upstream's tabs are hidden, never destroyed (`index.html:148-159`): leaving Zones
and clicking it again finds the filter, the page and the open zone as they were
(`zone.js:663-670` reads them back), Administration on the sub-tab it was left on
(`auth.js:845-860`), Settings on its own sub-tab, Query Logs with its filters
(`logs.js` reloads only the apps' list), DNS Client with its form and its answer.
Here a section is unmounted when another opens, and the sidebar sent every
section to its first sub-section with a clean address.

What a screen has on show is in the address bar already (`lib/url-state.ts`:
filters, page, the open zone or node), so the address is what is kept: for each
section, the sub-section it was left on, and for each sub-section, its search.
The sidebar goes back to both. What a screen holds outside the bar (a field typed
but not sent) has its own memory where upstream keeps it.

Kept in the page's memory and nothing else (`app/while-open.ts`): a reload starts
on clean sections, as upstream's does.
*/

const SECTIONS = 'leftSection'
const SEARCHES = 'leftSearch'

/** The section and sub-section slugs of an address under the console's root. */
function parts(pathname: string): string[] {
  const base = appRoot()
  return pathname.startsWith(base) ? pathname.slice(base.length).split('/').filter(Boolean) : []
}

/**
 * Notes where the console stands before it goes elsewhere: the section's
 * sub-section and that page's search. Every way out calls it (the sidebar, the
 * palette, `navigateTo`, the jumps between screens): after the move the screen
 * that goes takes its parameters out of the bar.
 */
export function rememberHere(): void {
  const [section, sub] = parts(window.location.pathname)
  if (section == null) return
  const page = `${section}/${sub ?? ''}`
  keep(SECTIONS, { ...recall<Record<string, string | null>>(SECTIONS), [section]: sub ?? null })
  keep(SEARCHES, { ...recall<Record<string, string>>(SEARCHES), [page]: window.location.search })
}

/** The sub-section's slug a section was left on, if it was. */
export function leftSub(section: string): string | null | undefined {
  return recall<Record<string, string | null>>(SECTIONS)?.[section]
}

/** The search a sub-section (by its slug, `null` for none) was left with, or `''`. */
export function leftSearch(section: string, subSlug: string | null): string {
  return recall<Record<string, string>>(SEARCHES)?.[`${section}/${subSlug ?? ''}`] ?? ''
}

/*
What a screen holds outside the bar: a field typed and not sent, an answer on
show. Upstream's hidden tab keeps them (DNS Client's form and answer, Query Logs'
form and table, Zones' filter fields, which `refreshZones` reads back on the tab's
click, `zone.js:663-664`).

A screen notes them under its own key with the address it was on, and takes them
back only when it opens on that same address: coming back through the sidebar,
which restores the address (above). A link, a reload or a jump from another screen
brings an address, or a request, of its own, and that wins.
*/
const SCREENS = 'leftScreen'

/** Notes what a screen holds, with the address it holds it at. */
export function keepScreen(key: string, value: unknown): void {
  const address = window.location.pathname + window.location.search
  keep(SCREENS, { ...recall<Record<string, { address: string; value: unknown }>>(SCREENS), [key]: { address, value } })
}

/** What a screen held, if it is opening on the address it held it at. */
export function leftScreen<T>(key: string): T | undefined {
  const kept = recall<Record<string, { address: string; value: unknown }>>(SCREENS)?.[key]
  return kept != null && kept.address === window.location.pathname + window.location.search ? (kept.value as T) : undefined
}
