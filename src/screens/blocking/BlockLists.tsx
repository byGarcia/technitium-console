import { useCallback, useContext, useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { readSettings, setSettings, forceUpdateBlockLists } from '../../api/settings'
import { getDashboardStats } from '../../api/dashboard'
import { useLeaveGuard } from '../../app/leave-guard'
import { toTrail } from '../../app/route'
import { loadQuickList, type QuickEntry } from '../../lib/quick-lists'
import { nextUpdateText } from '../settings/panes/Blocking'
import { SectionHeader } from '../../ui/SectionHeader'
import { Panel, Body } from '../../ui/Panel'
import { ExpandAll, useDetails } from '../../ui/ExpandAll'
import { RowAction, Table } from '../../ui/Table'
import tbl from '../../ui/Table.module.css'
import { DataTable, DataFoot, End } from '../../ui/DataTable'
import { Card, statStyles } from '../../ui/StatCard'
import { Field, Input, Select } from '../../ui/Field'
import { Button } from '../../ui/Button'
import { PermissionButton } from '../../ui/PermissionButton'
import { Confirm } from '../../ui/Confirm'
import { Notifier } from '../../ui/Notifier'
import { Failure, Loading } from '../../ui/Empty'
import { RouteLink } from '../../ui/RouteLink'
import { Icon } from '../../ui/Icon'
import { noticeFromFailure, type Notice } from '../../lib/notice'
import {
  addHeading, addListTo, applyQuickTo, canMove, canToggle, changesOf, changesText, fromUrls, headingIndexes, headingName,
  headingProblem, listName, moveLine, removeHeading, renameHeading, saveBody, toggleLine,
  type ListLine,
} from './list-lines'
import { Locked } from './Locked'
import { hostsOf, moreLists } from './extra-lists'
import { missing, type Permissions } from './permissions'
import shared from './Blocking.module.css'
import styles from './BlockLists.module.css'
import { UrlText } from '../../ui/UrlText'
import { ThisServerName } from '../../ui/ClusterNodeSelect'
import { fromNow, minuteStamp } from '../../lib/dates'
import { changeText, keepReading, lastUpdateOf, readReadings, type Reading } from './list-history'
import { sizeOf, sizeReadText, useListSizes, type ListSize } from './list-sizes'
import { ListsOnNodes } from './ListsOnNodes'
import type { ClusterNode } from '../../ui/ClusterNodeSelect'

/*
The Lists tab: the "Allow / Block List URLs" field of Settings > Blocking drawn as a
table. OURS as a table; every line is the server's own grammar (`list-lines.ts`).

Upstream's words here: `Quick Add` and its `None`, `Update Now`, the next-update
value (`nextUpdateText`, shared with Settings), the update confirmation sentence and
every alert of the update and the save. Everything else is OURS:
- the figures `Block List Domains` and `Allow List Domains`, and `Next update ·
  every N h` (upstream's label is "Block List Next Update On");
- the panel titles `Lists`, `Block Lists`, `Add a list`, and `Update Block Lists`
  with its `Update` button (upstream asks with a bare `confirm()`);
- the field label `List URL` (upstream's is "Allow / Block List URLs"), its
  placeholder, the `file://` help line, the invalid-URL hint and `This list is
  already in the table.`; `Add block list` / `Add allow list`;
- the table: the columns `Enabled`, `List` and `Type`, the types `Block` and `Allow`,
  `Remove`, `Move up` / `Move down`, `No lists`, and the row controls' aria-labels;
- the groups (2026-10-15): a comment line drawn as a group heading (`list-lines.ts`,
  GROUPS) with its `N list(s)`, `No group` for the lists before the first heading,
  `Unnamed group` for a bare `#`, `Rename`, `Ungroup`, `Add group`, `Group name`,
  `Cancel`, the field `Add to group`, and `headingProblem`'s sentences;
- the table's foot: `N list(s) · N disabled · N group(s)`;
- the subtitle under the title (`LISTS_SUBTITLE`);
- the unsaved-changes bar (2026-10-15): `Unsaved changes to the block list URLs:`
  and what changed, in `changesText`'s words (`N added`, `N removed`, `N switched on`,
  `N switched off`, `N changed`, `N moved`, `N group(s) added`, `renamed`,
  `removed`; `list-lines.ts`, WHAT CHANGED), `Discard`, and `Save`, shortened from
  upstream's "Save Settings" (index.html:2460); and the Lists tab's mark while there
  are unsaved changes, read as `unsaved changes` (`onDirty`, `Blocking.tsx`);
- the two `Could not read …` sentences and the link to Blocking › Settings;
- Quick Add's search (`Search lists`, `No lists match`) and its second catalogue, the
  console's own (`extra-lists.ts`), under `More lists` after Technitium's;
- (2026-11-06, deviation 32) the Next update cell's `Last updated <time>, <ago>`,
  worked out from the server's own two values (`list-history.ts`, `lastUpdateOf`);
  the fourth cell `Block list growth` with its readings (`<time>`, the count, its
  change as `+1,904`), `No readings yet.` and its sentence `Recorded by this browser each time
  the count changes.`, and under the Block List Domains figure the last change,
  `<change> since <time>` (`list-history.ts`); and
  the save bar's `Save and Update Now`, which runs Save and then, only if Save
  succeeded and left lists to update, Update Now with its own confirmation, calls
  and texts.

Quick Add here lists Technitium's catalogue first, as Settings does, then ours. An
entry of ours is chosen exactly as one of theirs (`applyQuick`), and its single-URL
entries name their rows too. Its search matches the name and the URL's host.

On an initialised cluster (deviation 39) the card `Block Lists Across Nodes` (`ListsOnNodes.tsx`)
draws each node's count and schedule, and Update Now moves into it as `Update Now on
All Nodes`: the call carries no `node` and the server passes it on to all nodes.

No node selector: `blockListUrls` is a CLUSTER-WIDE parameter (`nodeScope`,
settings/model.ts:514), so it is read and saved on the cluster when there is one and
on this server when there is not, which is what Settings does with the aggregate.

Groups and moves are kept with everything else: a heading is a line like any other,
so adding, renaming or removing one, and moving a list, only changes `lines`.

Changes are KEPT until Save, as upstream's Save Settings keeps the textarea:
`Quick Add > None` empties every list, and saving on each click would make that one
click unrecoverable. One save also means one request, so quick changes cannot land
out of order.
*/

/* The value of an entry of ours in Quick Add: by position, so a name shared with an
   entry of Technitium's still picks the right one. */
const MORE = 'more:'

const KIND_LABEL = { block: 'Block', allow: 'Allow' } as const
const KIND_CLASS = { block: styles.block, allow: styles.allow } as const
/* An icon and a word, not only a colour, as the Rule column of Rules: the same two
   icons, so a block list and a blocked rule read as the same kind. */
const KIND_ICON = { block: 'blocked', allow: 'allowed' } as const

/*
The add field takes the bare URL; the buttons choose block or allow. Both sentences
are OURS. `addList` only refuses an identical line, so the table checks the rest
here: a `#` or `!` typed by hand would make the field say one thing and the button
another, and the same URL switched off or on the other list would be a second row
the server loads twice.
*/
const MSG_PREFIX = 'Enter the URL without # or !; use the buttons to choose block or allow.'
const MSG_DUPLICATE = 'This list is already in the table.'
/* OURS: `dashboard/stats/get` failed, which is not the same as zero domains. */
const COUNTS_FAILED = 'Could not read the counts.'

/*
After a Save or an Update Now the server reloads the lists in the background, and
the counts change when it has finished, not at once. Until then both figures say "Updating…" (OURS).

How the end is told, from the server (v15.5.1): `blockListNextUpdatedOn` is the last
SUCCESSFUL update plus the interval (WebServiceSettingsApi.cs:384), and the last update
only moves when a download ends well (BlockListZoneManager.cs:674-692). While it
reloads, then, the server keeps answering the OLD date (a future one, so "Updating
Now" is no signal). The value is captured when the action is taken (Save: from its
own answer; Update Now: read just before the call) and the settings are read every
POLL_MS until it differs; then the counts are read once more. POLL_LIMIT_MS bounds the
wait (a download that fails never moves the date), and at the limit the counts are read
anyway. A second Save or Update Now while waiting captures again and starts the limit
again.
*/
const UPDATING = 'Updating…'
const POLL_MS = 3000
const POLL_LIMIT_MS = 120_000

/** A reload being waited for: the date captured when it was asked for. Each one is a
    new object, so a second action restarts the wait even with the same date. */
type Reload = { from: string | null }

/*
Whether a Save makes the server reload. Only when the set of lines changed, by its
`HasSameItems` (TechnitiumLibrary CollectionExtensions.cs: same count, every item of
the one in the other, order aside; BlockListZoneManager.cs:512-523), and there is
something to reload with a timer to do it: with no lines the server flushes the zones
there and then (`Flush()`, :527), and with the interval at 0 it reloads nothing.
*/
function sameItems(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((x) => b.includes(x))
}

/** What the tab is for, under its title. OURS (CONVENTIONS.md, deviation 2). */
export const LISTS_SUBTITLE = 'The block and allow lists the server downloads. Changes to them wait until you save.'

/** A heading being written: an existing group by its ordinal, or a new one. */
type Editing = { group: number | 'new'; value: string; problem: string | null }

const UNNAMED = 'Unnamed group'
const nameOf = (line: ListLine) => headingName(line) || UNNAMED
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/*
The heading editor: one field, its verb and `Cancel`. Enter takes it and Escape
leaves it, as a field in a row should; the sentence that refuses a name goes under
the field, once (the design rule).
*/
function HeadingEditor({
  editing,
  verb,
  onChange,
  onSubmit,
  onCancel,
}: {
  editing: Editing
  verb: string
  onChange: (value: string) => void
  onSubmit: () => void
  onCancel: () => void
}) {
  const problemId = useId()
  return (
    <form
      className={styles.editor}
      onSubmit={(e: FormEvent) => {
        e.preventDefault()
        onSubmit()
      }}
    >
      <Input
        autoFocus
        aria-label="Group name"
        className={`${styles.bad} ${styles.editorField}`}
        value={editing.value}
        aria-invalid={editing.problem != null || undefined}
        aria-describedby={editing.problem != null ? problemId : undefined}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.preventDefault()
            onCancel()
          }
        }}
      />
      <Button size="sm" variant="primary" type="submit">{verb}</Button>
      <Button size="sm" type="button" onClick={onCancel}>Cancel</Button>
      {editing.problem != null && (
        <p id={problemId} className={styles.invalid}>{editing.problem}</p>
      )}
    </form>
  )
}

/*
A cell of the strip that counts what the lists hold. A failed read says so instead
of a zero; while the server reloads the lists, the figure dims and `Updating…`
says why.
*/
function CountCard({
  title,
  colour,
  value,
  failed,
  reloading,
  since,
}: {
  title: string
  colour: string
  value: number | undefined
  failed: boolean
  reloading: boolean
  /** The figure's last change, from the readings kept in this browser. */
  since?: string | null
}) {
  return (
    <Card title={title} colour={colour}>
      <div className={statStyles.body}>
        {failed ? (
          <Failure>{COUNTS_FAILED}</Failure>
        ) : (
          <div className={`${statStyles.figure}${reloading ? ` ${styles.stale}` : ''}`}>
            {value == null ? '—' : value.toLocaleString()}
          </div>
        )}
        {reloading && <div className={styles.pending}>{UPDATING}</div>}
        {!reloading && !failed && since != null && <div className={statStyles.caption}>{since}</div>}
      </div>
    </Card>
  )
}

/*
The count over time (deviation 32, `list-history.ts`): the newest readings this
browser kept of `Block List Domains`, each with its change against the one before.
Three are drawn; up to 30 are kept, so the oldest drawn still has its change.
*/
const READINGS_SHOWN = 3

/** `+1,904 since <time>`: the figure on screen against the reading before it. */
function lastChange(readings: Reading[], count: number | undefined): string | null {
  const n = readings.length
  if (count == null || n < 2 || readings[n - 1].count !== count) return null
  return `${changeText(count, readings[n - 2].count)} since ${minuteStamp(readings[n - 2].at)}`
}

function ReadingsCard({ readings }: { readings: Reading[] }) {
  const shown = readings.slice(-READINGS_SHOWN).reverse()
  const from = readings.length - shown.length
  return (
    <Card title="Block list growth" colour="var(--ch-block)">
      <div className={statStyles.body}>
        {shown.length === 0 ? (
          <div className={statStyles.quiet}>No readings yet.</div>
        ) : (
          <ol className={styles.readings} aria-label="Block List Domains, newest first">
            {shown.map((r, i) => {
              const at = readings.length - 1 - i
              const change = changeText(r.count, at > 0 ? readings[at - 1].count : undefined)
              return (
                <li key={`${r.at}:${at}`}>
                  <span className={styles.readingAt}>{minuteStamp(r.at)}</span>
                  <span className={styles.readingCount}>{r.count.toLocaleString()}</span>
                  <span className={styles.readingChange}>{at >= from && change != null ? change : ''}</span>
                </li>
              )
            })}
          </ol>
        )}
        <p className={styles.readingsNote}>Recorded by this browser each time the count changes.</p>
      </div>
    </Card>
  )
}

/*
A list on ONE line (2026-11-06): its switch, its name (or, without one, its URL)
with the URL cut to the line after it, its kind, and its controls: Move up, Move
down, Remove and `Details`, which opens the URL whole under the row. The names of
every control are the ones the row had.
*/
function ListRow({
  line,
  name,
  off,
  modifyNeed,
  canUp,
  canDown,
  onToggle,
  onUp,
  onDown,
  onRemove,
  size,
  withSizes,
}: {
  line: ListLine & { kind: 'block' | 'allow' }
  name: string | null
  /** What the server's log says the list holds (`list-sizes.ts`), when it says. */
  size: ListSize | undefined
  /** Whether the table has its `Domains` column: it has once any list has a size. */
  withSizes: boolean
  off: boolean
  modifyNeed: string | undefined
  canUp: boolean
  canDown: boolean
  onToggle: () => void
  onUp: () => void
  onDown: () => void
  onRemove: () => void
}) {
  const [open, setOpen] = useDetails()
  const detail = useId()
  const l = line
  const faded = !l.enabled ? styles.off : undefined
  const what = `${l.kind} list ${l.url ?? ''}`
  const url = l.url ?? l.raw
  return (
    <>
      <tr className={open ? tbl.openRow : undefined}>
        <td className={styles.switchCell}>
          {canToggle(l) && (
            <label className={styles.switch}>
              <input
                type="checkbox"
                aria-label={`Enabled ${what}`}
                checked={l.enabled}
                disabled={off}
                onChange={onToggle}
              />
            </label>
          )}
        </td>
        <td className={`${styles.listCell} ${faded ?? ''}`}>
          <div className={styles.line} title={url}>
            {name != null && <span className={styles.name}>{name}</span>}
            <span className={name != null ? styles.urlAfter : styles.url}>{url}</span>
          </div>
          {/* The kind under the URL where the Type column is folded away. */}
          <span className={`${styles.kind} ${styles.kindInline} ${KIND_CLASS[l.kind]}`}>
            <Icon name={KIND_ICON[l.kind]} size={14} />
            {KIND_LABEL[l.kind]}
          </span>
        </td>
        {withSizes && (
          <td className={`${tbl.number} ${styles.sizeCell} ${faded ?? ''}`}>
            {size != null ? size.count.toLocaleString('en-US') : '—'}
          </td>
        )}
        <td className={`${faded ?? ''} ${styles.kindCell}`}>
          <span className={`${styles.kind} ${KIND_CLASS[l.kind]}`}>
            <Icon name={KIND_ICON[l.kind]} size={14} />
            {KIND_LABEL[l.kind]}
          </span>
        </td>
        <td className={tbl.actionsCell}>
          <div className={tbl.actions}>
            <RowAction icon="moveUp" name="Move up" aria-label={`Move up ${what}`}
              disabled={off || !canUp} onClick={onUp} />
            <RowAction icon="moveDown" name="Move down" aria-label={`Move down ${what}`}
              disabled={off || !canDown} onClick={onDown} />
            {modifyNeed == null ? (
              <RowAction icon="trash" name="Remove" variant="danger" aria-label={`Remove ${url}`} onClick={onRemove} />
            ) : (
              <PermissionButton size="sm" icon variant="danger" permission={modifyNeed} aria-label={`Remove ${url}`}>
                <Icon name="trash" size={15} />
              </PermissionButton>
            )}
            <RowAction
              icon={open ? 'chevronDown' : 'chevronRight'}
              name="Details"
              aria-expanded={open}
              aria-controls={detail}
              onClick={() => setOpen((v) => !v)}
            />
          </div>
        </td>
      </tr>
      {open && (
        <tr id={detail} className={tbl.detailRow}>
          <td colSpan={withSizes ? 5 : 4}>
            <dl className={styles.details}>
              {name != null && (
                <div>
                  <dt>Name</dt>
                  <dd>{name}</dd>
                </div>
              )}
              {size != null && (
                <>
                  <div>
                    <dt>Domains</dt>
                    <dd>{size.count.toLocaleString('en-US')}</dd>
                  </div>
                  <div>
                    <dt>Last read</dt>
                    <dd>{sizeReadText(size)}</dd>
                  </div>
                </>
              )}
              <div className={styles.detailWide}>
                <dt>List URL</dt>
                <dd className={styles.urlWhole}><UrlText url={url} /></dd>
              </div>
            </dl>
          </td>
        </tr>
      )}
    </>
  )
}

export function BlockLists({
  tabs,
  token,
  permissions,
  clusterInitialised = false,
  nodes = [],
  onDirty,
}: {
  tabs?: ReactNode
  token: string | null
  permissions: Permissions
  clusterInitialised?: boolean
  /** The session's cluster nodes, for `Block Lists Across Nodes` (deviation 39). */
  nodes?: ClusterNode[]
  /** Told whether there are unsaved changes, for the tab's mark; false on leaving. */
  onDirty?: (dirty: boolean) => void
}) {
  const node = clusterInitialised ? 'cluster' : ''
  const server = useContext(ThisServerName)
  const viewNeed = missing(permissions, 'Settings.canView')
  const modifyNeed = missing(permissions, 'Settings.canModify')
  const statsNeed = missing(permissions, 'Dashboard.canView')
  const invalidId = useId()

  const [saved, setSaved] = useState<ListLine[] | null>(null)
  const [readFailed, setReadFailed] = useState(false)
  const [lines, setLines] = useState<ListLine[]>([])
  const [next, setNext] = useState<string | null>(null)
  const [interval, setIntervalHours] = useState<number | null>(null)
  const [hasSaved, setHasSaved] = useState(false)
  const [counts, setCounts] = useState<{ block: number; allow: number } | null>(null)
  const [countsFailed, setCountsFailed] = useState(false)
  /** `Block List Domains` as this browser has seen it change (`list-history.ts`). */
  const [readings, setReadings] = useState<Reading[]>(() => readReadings(server))
  const [catalog, setCatalog] = useState<QuickEntry[]>([])
  /** The console's own entries, once Technitium's are known to leave out repeats. */
  const [more, setMore] = useState<QuickEntry[]>([])
  const [field, setField] = useState('')
  const [invalid, setInvalid] = useState<string | null>(null)
  const [notice, setNotice] = useState<Notice | null>(null)
  const [busy, setBusy] = useState(false)
  const [askUpdate, setAskUpdate] = useState(false)
  /** Update Now was triggered and its wait has not ended: `Block Lists Across Nodes` says so. */
  const [forced, setForced] = useState(false)
  /** Counted up each time the counts are read again after a change, so `Block Lists Across
      Nodes` reads with them (it reads on its own when it is drawn). */
  const [countsRead, setCountsRead] = useState(0)
  const onEachNode = clusterInitialised && nodes.length > 0
  /** The group "Add a list" and Quick Add put lists into: a heading's ordinal, -1 for none. */
  const [group, setGroup] = useState(-1)
  const [editing, setEditing] = useState<Editing | null>(null)
  /* Closing the editor removes the field that held the focus: it goes back to the
     button that opened it, found by its name once the table is drawn again. */
  const table = useRef<HTMLDivElement>(null)
  const focusAfter = useRef<string | null>(null)
  useEffect(() => {
    const name = focusAfter.current
    if (name == null || editing != null) return
    focusAfter.current = null
    const target = [...(table.current?.querySelectorAll('button') ?? [])].find(
      (b) => (b.getAttribute('aria-label') ?? b.textContent) === name,
    )
    target?.focus()
  }, [editing, lines])
  /* What would be saved, against what the server answered. */
  const changes = saved == null ? '' : changesText(changesOf(saved, lines))
  const dirty = changes !== ''
  useEffect(() => {
    onDirty?.(dirty)
  }, [dirty, onDirty])
  useEffect(() => () => onDirty?.(false), [onDirty])
  /* Leaving the tab with them asks first (deviation 51). */
  useLeaveGuard(dirty, (to) => to.split('?')[0] === toTrail({ section: 'blocking', sub: 'Lists' }))

  /** The server is reloading the lists: the counts on screen are not current yet. */
  const [reloading, setReloading] = useState<Reload | null>(null)
  /** The lines as the server last answered them, to tell whether a Save reloads. */
  const serverUrls = useRef<string[]>([])
  /** `blockListNextUpdatedOn` as the server last answered it. */
  const serverNext = useRef<string | null>(null)
  /* Set by a Save whose URL change started the server's own reload (Save and Update Now). */
  const saveStartedReload = useRef(false)
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  useEffect(() => {
    if (viewNeed != null) return
    let live = true
    void readSettings(token, node).then((r) => {
      if (!live) return
      /* As every other tab: with nothing on screen, the notice carries the server's
         message, and the table slot says the read failed. */
      if (r.kind !== 'ok') {
        setReadFailed(true)
        setNotice(noticeFromFailure(r))
        return
      }
      const s = r.data
      const read = fromUrls(s.blockListUrls)
      setSaved(read)
      setLines(read)
      // `settings/get` OMITS this key when it is null (CONVENTIONS.md): absent is "Not Scheduled".
      setNext(s.blockListNextUpdatedOn ?? null)
      serverNext.current = s.blockListNextUpdatedOn ?? null
      serverUrls.current = s.blockListUrls ?? []
      setIntervalHours(s.blockListUpdateIntervalHours)
      setHasSaved(s.blockListUrls != null)
    })
    return () => {
      live = false
    }
  }, [token, node, viewNeed])

  useEffect(() => {
    let live = true
    void loadQuickList('quick-block-lists').then((e) => {
      if (!live) return
      setCatalog(e)
      setMore(moreLists(e))
    })
    return () => {
      live = false
    }
  }, [])

  const readCounts = useCallback(async () => {
    if (statsNeed != null) return
    const r = await getDashboardStats(token, 'LastHour', undefined, node)
    if (!mounted.current) return
    if (r.kind !== 'ok') {
      setCountsFailed(true)
      return
    }
    setCountsFailed(false)
    setCounts({ block: r.data.stats.blockListZones, allow: r.data.stats.allowListZones })
    setReadings(keepReading(server, r.data.stats.blockListZones))
  }, [token, node, statsNeed, server])

  useEffect(() => {
    void readCounts()
  }, [readCounts])

  /* What each list holds, from the server's log (deviation 57, `list-sizes.ts`): for
     the lists the server has, switched on, and read again when it reloads them. */
  const sizes = useListSizes(
    token,
    'server',
    (saved ?? []).flatMap((l) => (l.kind !== 'comment' && l.enabled && l.url != null ? [l.url] : [])),
    viewNeed == null && missing(permissions, 'Logs.canView') == null,
    countsRead,
  )
  const withSizes = lines.some((l) => l.kind !== 'comment' && l.enabled && sizeOf(sizes, 'server', l.url) != null)
  const span = withSizes ? 5 : 4

  /* The wait described at POLL_MS: armed by a Save or an Update Now. Until it ends the
     next-update line keeps what the action left there ("Updating Now" after Update
     Now, main.js:2352-2356). */
  useEffect(() => {
    if (reloading == null) return
    let live = true
    let timer: ReturnType<typeof setTimeout> | undefined
    const started = Date.now()
    const tick = async () => {
      const r = await readSettings(token, node)
      if (!live) return
      const now = r.kind !== 'ok' ? undefined : (r.data.blockListNextUpdatedOn ?? null)
      const finished = now !== undefined && now !== reloading.from
      if (!finished && Date.now() - started < POLL_LIMIT_MS) {
        timer = setTimeout(() => void tick(), POLL_MS)
        return
      }
      if (now !== undefined) {
        setNext(now)
        serverNext.current = now
      }
      await readCounts()
      if (live) {
        setReloading(null)
        setForced(false)
        setCountsRead((n) => n + 1)
      }
    }
    timer = setTimeout(() => void tick(), POLL_MS)
    return () => {
      live = false
      clearTimeout(timer)
    }
  }, [reloading, token, node, readCounts])

  if (viewNeed != null) {
    return (
      <>
        <SectionHeader section="Blocking" title="Lists" subtitle={LISTS_SUBTITLE} tabs={tabs} />
        <Locked title="Block Lists" need={viewNeed} />
      </>
    )
  }

  const off = modifyNeed != null
  const loading = saved == null
  const last = lastUpdateOf(next, interval)
  const heads = headingIndexes(lines)
  /* What the chosen group still means: a Discard or a Quick Add that emptied the
     headings leaves an ordinal that no longer exists, and that is no group. */
  const target = group < heads.length ? group : -1
  const edit = editing != null && (editing.group === 'new' || editing.group < heads.length) ? editing : null

  function submitHeading() {
    if (edit == null) return
    const problem = headingProblem(edit.value)
    if (problem != null) {
      setEditing({ ...edit, problem })
      return
    }
    if (edit.group === 'new') {
      setLines(addHeading(lines, edit.value))
      // The new group is the one the next list goes into.
      setGroup(heads.length)
      focusAfter.current = 'Add group'
    } else {
      setLines(renameHeading(lines, heads[edit.group], edit.value))
      focusAfter.current = `Rename group ${edit.value.trim()}`
    }
    setEditing(null)
  }

  function cancelEditing() {
    if (edit == null) return
    focusAfter.current = edit.group === 'new' ? 'Add group' : `Rename group ${nameOf(lines[heads[edit.group]])}`
    setEditing(null)
  }

  function ungroup(g: number) {
    setLines(removeHeading(lines, heads[g]))
    // Its lists joined the group above, and so does the choice of group.
    if (target >= g) setGroup(target - 1)
    if (edit != null && edit.group !== 'new' && edit.group >= g) setEditing(null)
  }

  function add(kind: 'block' | 'allow') {
    const url = field.trim()
    if (url === '') return
    if (url.startsWith('#') || url.startsWith('!')) {
      setInvalid(MSG_PREFIX)
      return
    }
    if (lines.some((l) => l.url === url)) {
      setInvalid(MSG_DUPLICATE)
      return
    }
    setLines(addListTo(lines, url, kind, target))
    setField('')
    setInvalid(null)
  }

  /** Save. True when it succeeded and left lists for Update Now to download. */
  async function save(): Promise<boolean> {
    setBusy(true)
    const r = await setSettings(token, saveBody(lines, node))
    setBusy(false)
    if (r.kind !== 'ok') {
      setNotice(noticeFromFailure(r))
      return false
    }
    const read = fromUrls(r.data.response.blockListUrls)
    setSaved(read)
    setLines(read)
    setHasSaved(r.data.response.blockListUrls != null)
    // The response carries the server's schedule, as Settings redraws from it: emptying
    // the lists stops the timer, and the key then comes back omitted ("Not Scheduled").
    const answered = r.data.response.blockListNextUpdatedOn ?? null
    setNext(answered)
    setIntervalHours(r.data.response.blockListUpdateIntervalHours)
    // Settings.tsx:253-257, title and sentence.
    setNotice({ type: 'success', title: 'Settings Saved!', text: 'DNS Server settings were saved successfully.' })
    // See `sameItems`: whether, and how, the counts change.
    const urls = r.data.response.blockListUrls ?? []
    const changed = !sameItems(urls, serverUrls.current)
    serverUrls.current = urls
    serverNext.current = answered
    const interval = r.data.response.blockListUpdateIntervalHours ?? 0
    const canUpdate = r.data.response.blockListUrls != null
    if (!changed) return canUpdate
    if (urls.length > 0 && interval > 0) {
      setReloading({ from: answered })
      saveStartedReload.current = true
    }
    else {
      /* The wait this Save ends may be Update Now's: its `Updating Now` ends with it,
         since the poll that would have cleared it is torn down. */
      setReloading(null)
      setForced(false)
      void readCounts()
      setCountsRead((n) => n + 1)
    }
    return canUpdate
  }

  /*
  Save and Update Now: Save as it is, and then, only when it succeeded, Update Now as
  it is, from its confirmation on. Update Now is offered only while there are saved
  lists (`hasSaved`), so a Save that empties them stops there.
  */
  async function saveAndUpdate() {
    saveStartedReload.current = false
    const canUpdate = await save()
    /* A change of the URLs with a schedule on already has the server downloading the
       lists (`reloading`): a second, forced download on top would repeat it. */
    if (canUpdate && !saveStartedReload.current) setAskUpdate(true)
  }

  async function updateNow() {
    setAskUpdate(false)
    setBusy(true)
    // The date to wait on, read just before the call (see POLL_MS); the last answer
    // known if the read fails.
    const before = await readSettings(token, node)
    const from = before.kind !== 'ok' ? serverNext.current : (before.data.blockListNextUpdatedOn ?? null)
    const ok = await forceUpdateBlockLists(token)
    setBusy(false)
    if (!ok) return
    // main.js:2356. The label becomes "Updating Now" without reloading the settings.
    setNext(new Date(0).toISOString())
    setNotice({ type: 'success', title: 'Updating Block List!', text: 'Block list update was triggered successfully.' })
    setForced(true)
    setReloading({ from })
  }

  /* What names a row: Technitium's entries first, so theirs wins a shared URL. */
  const named = [...catalog, ...more]

  const listsCount = lines.filter((l) => l.kind !== 'comment').length
  const disabledCount = lines.filter((l) => l.kind !== 'comment' && !l.enabled).length
  const groupCount = heads.length

  /* The lists of each group, to say how many it holds. */
  const groupSize = (g: number) => (heads[g + 1] ?? lines.length) - (g < 0 ? 0 : heads[g] + 1)

  function headingRow(key: string, name: string, count: number, controls: ReactNode) {
    return (
      <tr key={key} className={styles.groupRow}>
        <th colSpan={span} scope="colgroup">
          <div className={styles.groupHead}>
            <span className={styles.groupName}>{name}</span>
            <span className={styles.groupCount}>{plural(count, 'list', 'lists')}</span>
            {controls != null && <span className={styles.spacer} />}
            {controls}
          </div>
        </th>
      </tr>
    )
  }

  /* One row per line. A key that follows the line and not its place, so a list that
     moves or switches keeps its row, and the focus stays on the button pressed. */
  const seen = new Map<string, number>()
  const rows: ReactNode[] = []
  if (heads.length > 0 && heads[0] > 0) rows.push(headingRow('none', 'No group', groupSize(-1), null))
  lines.forEach((l, i) => {
    if (l.kind === 'comment') {
      const g = heads.indexOf(i)
      const name = nameOf(l)
      rows.push(
        edit != null && edit.group === g ? (
          <tr key={`H:${g}`} className={styles.groupRow}>
            <th colSpan={span} scope="colgroup">
              <HeadingEditor
                editing={edit}
                verb="Rename"
                onChange={(value) => setEditing({ ...edit, value, problem: null })}
                onSubmit={submitHeading}
                onCancel={cancelEditing}
              />
            </th>
          </tr>
        ) : (
          headingRow(`H:${g}`, name, groupSize(g), (
            <>
              <PermissionButton size="sm" permission={modifyNeed} aria-label={`Rename group ${name}`}
                onClick={() => setEditing({ group: g, value: headingName(l), problem: null })}>
                Rename
              </PermissionButton>
              <PermissionButton size="sm" permission={modifyNeed} aria-label={`Ungroup ${name}`}
                onClick={() => ungroup(g)}>
                Ungroup
              </PermissionButton>
            </>
          ))
        ),
      )
      return
    }
    const id = `${l.kind}:${l.url}`
    const n = seen.get(id) ?? 0
    seen.set(id, n + 1)
    const name = l.url == null ? null : listName(l.url, named)
    rows.push(
      <ListRow
        key={`L:${id}:${n}`}
        line={l as ListLine & { kind: 'block' | 'allow' }}
        name={name}
        size={l.enabled ? sizeOf(sizes, 'server', l.url) : undefined}
        withSizes={withSizes}
        off={off}
        modifyNeed={modifyNeed}
        canUp={canMove(lines, i, -1)}
        canDown={canMove(lines, i, 1)}
        onToggle={() => setLines((all) => all.map((x, j) => (j === i ? toggleLine(x) : x)))}
        onUp={() => setLines((all) => moveLine(all, i, -1))}
        onDown={() => setLines((all) => moveLine(all, i, 1))}
        onRemove={() => setLines((all) => all.filter((_, j) => j !== i))}
      />,
    )
  })
  if (edit != null && edit.group === 'new') {
    rows.push(
      <tr key="H:new" className={styles.groupRow}>
        <th colSpan={span} scope="colgroup">
          <HeadingEditor
            editing={edit}
            verb="Add group"
            onChange={(value) => setEditing({ ...edit, value, problem: null })}
            onSubmit={submitHeading}
            onCancel={cancelEditing}
          />
        </th>
      </tr>,
    )
  }

  return (
    <>
      <SectionHeader section="Blocking" title="Lists" subtitle={LISTS_SUBTITLE} tabs={tabs} />
      <Notifier notice={notice} onClose={() => setNotice(null)} />

      <div className={shared.stack}>
        {/*
        What the lists give the server, as the strip of cells every list screen opens
        with (`ui/StatCard`): how many domains the block lists and the allow lists
        hold, and when they are downloaded next, with upstream's Update Now in that
        cell. While the server reloads, the two counts dim and say so.
        */}
        <div className={`${statStyles.grid} ${shared.inStack} ${styles.strip}`}>
          {statsNeed != null ? (
            <>
              <Locked title="Block List Domains" need={statsNeed} />
              <Locked title="Allow List Domains" need={statsNeed} />
            </>
          ) : (
            <>
              <CountCard title="Block List Domains" colour="var(--ch-block)" value={counts?.block}
                failed={countsFailed} reloading={reloading != null} since={lastChange(readings, counts?.block)} />
              <CountCard title="Allow List Domains" colour="var(--ch-ok)" value={counts?.allow}
                failed={countsFailed} reloading={reloading != null} />
            </>
          )}
          <Card
            title={`Next update${interval != null && interval > 0 ? ` · every ${interval} h` : ''}`}
            colour="var(--ch-total)"
          >
            <div className={statStyles.body}>
              <div className={statStyles.figure}>{loading ? '—' : nextUpdateText(next)}</div>
              {!loading && last != null && (
                <div className={statStyles.caption}>{`Last updated ${minuteStamp(last)}, ${fromNow(last)}`}</div>
              )}
              {/* On a cluster it is `Block Lists Across Nodes`'s, named for what it does (deviation 39). */}
              {!onEachNode && (
                <div className={statStyles.actions}>
                  <PermissionButton lead="refresh" size="sm"
                    permission={modifyNeed}
                    disabled={busy || !hasSaved}
                    onClick={() => setAskUpdate(true)}
                  >
                    Update Now
                  </PermissionButton>
                </div>
              )}
            </div>
          </Card>
          {statsNeed != null ? <Locked title="Block list growth" need={statsNeed} /> : <ReadingsCard readings={readings} />}
        </div>

        {onEachNode && (
          <ListsOnNodes
            token={token}
            nodes={nodes}
            withCounts={statsNeed == null}
            modifyNeed={modifyNeed}
            canUpdate={!busy && hasSaved}
            updating={forced}
            refreshOn={countsRead}
            onUpdate={() => setAskUpdate(true)}
          />
        )}

        <Panel title="Add a list">
          <Body>
            {/* Above both ways in, the URL and Quick Add, because it serves both. */}
            <div className={styles.target}>
              <Field label="Add to group">
                {(id) => (
                  <Select
                    id={id}
                    disabled={off || loading || heads.length === 0}
                    value={String(target)}
                    onChange={(ev) => setGroup(Number(ev.target.value))}
                  >
                    <option value="-1">No group</option>
                    {heads.map((h, g) => (
                      <option key={g} value={String(g)}>{nameOf(lines[h])}</option>
                    ))}
                  </Select>
                )}
              </Field>
            </div>
            <div className={styles.add}>
              <Field label="List URL">
                {(id) => (
                  <Input
                    id={id}
                    mono
                    className={styles.bad}
                    placeholder="https://…/hosts"
                    value={field}
                    disabled={off || loading}
                    aria-invalid={invalid != null || undefined}
                    aria-describedby={invalid != null ? invalidId : undefined}
                    onChange={(e) => {
                      setField(e.target.value)
                      setInvalid(null)
                    }}
                  />
                )}
              </Field>
              <PermissionButton lead="add" variant="primary" permission={modifyNeed} disabled={loading} onClick={() => add('block')}>
                Add block list
              </PermissionButton>
              <PermissionButton lead="add" permission={modifyNeed} disabled={loading} onClick={() => add('allow')}>
                Add allow list
              </PermissionButton>
              {/* The URL's own sentences stay under it, in the URL's column. */}
              {invalid != null && (
                <p id={invalidId} className={styles.invalid}>
                  {invalid}
                </p>
              )}
              <p className={styles.help}>
                Use <code>file://</code> for a list stored on this server. Hosts, plain domain, wildcard or
                Adblock Plus files.
              </p>
              {/* Its own line under the URL, as wide as the URL, as upstream draws it
                  (`index.html:2156-2157`, `width: 100%`): the catalogue's names run to
                  86 characters and a trigger beside the buttons cut them to one letter. */}
              <div className={styles.quick}>
                <Field label="Quick Add">
                  {(id) => (
                    <Select
                      id={id}
                      disabled={off || loading}
                      value=""
                      searchable
                      searchLabel="Search lists"
                      noMatchText="No lists match"
                      onChange={(ev) => {
                        const chosen = ev.target.value
                        if (chosen === '') return
                        const entry = chosen === 'none'
                          ? 'none'
                          : chosen.startsWith(MORE)
                            ? more[Number(chosen.slice(MORE.length))]
                            : catalog.find((q) => q.name === chosen)
                        if (entry != null) setLines((l) => applyQuickTo(l, entry, target))
                      }}
                    >
                      <option value="" />
                      <option value="none">None</option>
                      {catalog.map((q) => (
                        <option key={q.name} value={q.name} data-search={hostsOf(q)}>{q.name}</option>
                      ))}
                      {more.length > 0 && (
                        <optgroup label="More lists">
                          {more.map((q, i) => (
                            <option key={`${MORE}${i}`} value={`${MORE}${i}`} data-search={hostsOf(q)}>
                              {q.name}
                            </option>
                          ))}
                        </optgroup>
                      )}
                    </Select>
                  )}
                </Field>
              </div>
            </div>
          </Body>
        </Panel>

        {/* ONE card: Add group in its toolbar, the lists one line each (the URL whole
            under the row's Details), the count in its foot. */}
        <div ref={table}>
          <DataTable
            toolbar={
              <>
                <PermissionButton lead="add" size="sm" permission={modifyNeed} disabled={loading || edit?.group === 'new'}
                  onClick={() => setEditing({ group: 'new', value: '', problem: null })}>
                  Add group
                </PermissionButton>
                <End>
                  <RouteLink to={{ section: 'blocking', sub: 'Settings' }}>More blocking settings in Blocking › Settings</RouteLink>
                </End>
              </>
            }
            foot={
              <DataFoot
                count={`${plural(listsCount, 'list', 'lists')} · ${disabledCount} disabled · ${plural(groupCount, 'group', 'groups')}`}
              />
            }
          >
            {readFailed ? (
              <Body><Failure>Could not read the block list settings.</Failure></Body>
            ) : saved == null ? (
              <Body><Loading /></Body>
            ) : (
              <Table
                header={
                  <>
                    <th className={styles.switchCell}>Enabled</th>
                    <th>List</th>
                    {withSizes && <th className={styles.sizeCell}>Domains</th>}
                    <th className={styles.kindCell}>Type</th>
                    <th className={tbl.actionsCell}><ExpandAll /></th>
                  </>
                }
                isEmpty={lines.length === 0 && edit?.group !== 'new'}
                emptyText="No lists"
                columns={span}
              >
                {rows}
              </Table>
            )}
          </DataTable>
        </div>

        {dirty && (
          <div className={styles.bar}>
            <span>Unsaved changes to the block list URLs: {changes}</span>
            <span className={styles.spacer} />
            <Button disabled={busy} onClick={() => saved && setLines(saved)}>Discard</Button>
            <PermissionButton lead="refresh" disabled={busy} permission={modifyNeed}
              onClick={() => void saveAndUpdate()}>
              Save and Update Now
            </PermissionButton>
            <PermissionButton variant="primary" disabled={busy} permission={modifyNeed} onClick={() => void save()}>
              Save
            </PermissionButton>
          </div>
        )}
      </div>

      <Confirm
        open={askUpdate}
        onClose={() => setAskUpdate(false)}
        title="Update Block Lists"
        label="Update"
        variant="primary"
        text="Are you sure to force download and update the block lists?"
        busy={busy}
        onConfirm={() => void updateNow()}
      />
    </>
  )
}
