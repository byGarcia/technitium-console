import type { Range } from '../api/dashboard'
import { keep, recall } from './while-open'

/*
The period the Dashboard and Clients read their figures for: one, shared by both.

Upstream has one period radio, on the Dashboard tab (`main.js:268`), and nothing
else reads a period. Clients is the Dashboard's Top Clients grown into a page
(CONVENTIONS, "The Clients page"), so it reads the same radio: a period chosen on
either page is the one the other opens on (for #46). Two memories made a user who
had set Last Week on the Dashboard find Clients on Last Hour.

Clients has no Custom. While the Dashboard is on Custom, Clients shows Last Hour,
what upstream's radio starts on, and the Dashboard keeps its Custom and its two
dates until a fixed period is chosen on either page.

Kept in the page's memory and nothing else (`app/while-open.ts`): a reload starts
on Last Hour, as upstream's does.
*/
export interface KeptPeriod {
  range: Range
  /** Custom's two fields, as typed. */
  start: string
  end: string
  /** The range Custom's Show was last pressed with. */
  requested: { start: string; end: string } | null
}

const KEY = 'period'
const NONE: KeptPeriod = { range: 'LastHour', start: '', end: '', requested: null }

export function recallPeriod(): KeptPeriod {
  return recall<KeptPeriod>(KEY) ?? NONE
}

export function keepPeriod(period: KeptPeriod): void {
  keep(KEY, period)
}

/** A fixed period chosen where there is no Custom: Custom's dates stay for the Dashboard. */
export function keepFixedPeriod(range: Exclude<Range, 'Custom'>): void {
  keep(KEY, { ...recallPeriod(), range, requested: null } satisfies KeptPeriod)
}
