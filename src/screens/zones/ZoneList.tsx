import { readParam, writeParams } from '../../lib/url-state'
import { keepScreen, leftScreen } from '../../app/left-routes'
import { useCallback, useEffect, useRef, useState } from 'react'
import { readPerPage, writePerPage } from '../../lib/stored-per-page'
import {
  deleteZone,
  deleteZones,
  disableZone,
  enableZone,
  zoneState,
  typeLabel,
  exportZone,
  listZones,
  listAllZones,
  zoneNameOf,
  resyncZone,
  ZONE_TYPES,
  ZONES_PER_PAGE,
  type Zone,
} from '../../api/zones'
import { Button } from '../../ui/Button'
import { Loading } from '../../ui/Empty'
import { StaleData } from '../StaleData'
import { Field, Input, Select } from '../../ui/Field'
import { SectionHeader } from '../../ui/SectionHeader'
import { DomainName } from '../../ui/DomainName'
import { Tag, type TagTone } from '../../ui/Tag'
import { Menu, MenuItem, Separator } from '../../ui/Menu'
import { minuteStamp as date } from '../../lib/dates'
import { statusText, pageWindow } from '../../lib/pagination'
import tbl from '../../ui/Table.module.css'
import { Th, useSort, type Keys, Table } from '../../ui/Table'
import styles from './Zones.module.css'
import type { Notice, Confirmation } from './types'
import { Pagination } from '../../ui/Pagination'
import { DataTable, DataFoot, End, Grow } from '../../ui/DataTable'
import { ZoneSummary } from './ZoneSummary'
import { zoneColour } from './zone-colours'
import { noticeFromFailure } from '../../lib/notice'
import { Segmented } from '../../ui/Segmented'
import type { ClusterNode } from '../../ui/ClusterNodeSelect'
import { AcrossNodes } from './AcrossNodes'
import { readAcrossFilter, type AcrossFilter } from './across-nodes'
import { QuickAdd } from './QuickAdd'

/*
The zone list. A replica of `refreshZones` (zone.js:649) and of the six actions
hanging off each row.

Two things from the original that look odd here and are deliberate:

  · **The "Delete Zones" button deletes what is checked and uses the same
    endpoint** as the single delete, with the parameter in plural. When some of
    them fail, the alert is NOT an error: it is a `warning` counting how many
    failed.

  · **Which actions a row offers depends on the zone type**, through five
    different lists that half overlap (`showResyncMenu`, and the four `switch` of
    Import / Export / Convert / Clone). They are not made uniform.
*/

/** The types that offer each action, exactly as zone.js:760-880 enumerates them. */
/** "Edit Zone" + "Edit Zone File" for these; "View Zone" for the rest (zone.js:829-839 in v15.5.1). */
const EDITABLE = ['Primary', 'Forwarder']
const RESYNC = ['Secondary', 'SecondaryForwarder', 'SecondaryCatalog', 'Stub']
const IMPORT = ['Primary', 'Forwarder']
const EXPORT = ['Primary', 'Forwarder', 'Secondary', 'SecondaryForwarder', 'SecondaryCatalog', 'Catalog']
const CONVERT = ['Primary', 'Secondary', 'SecondaryForwarder', 'Forwarder', 'SecondaryCatalog']
const CLONE = ['Primary', 'Forwarder']
/** `hideOptionsMenu` is false for the seven known types (zone.js:774-790). */
const WITH_OPTIONS = [...ZONE_TYPES] as string[]

export interface ZoneActions {
  onOpen: (zone: string) => void
  onEditZoneFile: (zone: string) => void
  onImport: (zone: string) => void
  onConvert: (zone: string, type: string) => void
  onClone: (zone: string) => void
  onPermissions: (zone: string) => void
  onOptions: (zone: string) => void
}

export interface ZoneListProps extends ZoneActions {
  token: string | null
  node?: string
  canModify: boolean
  canDelete: boolean
  onNotice: (a: Notice) => void
  onConfirm: (c: Confirmation) => void
  onAdd: () => void
  /** Changes when something from outside (a modal) forces a re-read of the list. */
  refresh: number
  /** The cluster's nodes: with an initialised cluster the list can show them all (deviation 33). */
  nodes?: ClusterNode[]
  clusterInitialised?: boolean
  /** The server's default record TTL, the quick add's TTL (deviation 34). */
  defaultRecordTtl?: number
}

const ZONES_PER_PAGE_KEY = 'optZonesPerPage'

/* The zone list's view in the address bar; `Zones` drops them with the section. */
export const LIST_PAGE = 'page'
export const LIST_NAME = 'name'
export const LIST_TYPE = 'type'
/* The view across cluster nodes (deviation 33): `?view=all`, its filter and its page. */
export const LIST_VIEW = 'view'
export const LIST_ACROSS = 'across'
export const LIST_ACROSS_PAGE = 'apage'

const LEFT_KEY = 'zoneList'

export function ZoneList({
  token,
  node = '',
  canModify,
  canDelete,
  onNotice,
  onConfirm,
  onAdd,
  onOpen,
  onEditZoneFile,
  onImport,
  onConvert,
  onClone,
  onPermissions,
  onOptions,
  refresh,
  nodes = [],
  clusterInitialised = false,
  defaultRecordTtl = 3600,
}: ZoneListProps) {
  const [zones, setZones] = useState<Zone[]>([])
  /* Every zone, for the summary over the list (`ZoneSummary`). */
  const [allZones, setAllZones] = useState<Zone[] | null>(null)
  /*
  Whether the first load has come back at all. `zones` starts as an empty array,
  so without this the wait was drawn exactly like a server with no zones: "1-0 (0)
  of 0 zones" and an empty table, which is the same lie the failure state was
  fixed for on this screen. Measured on 2026-09-07 with the state matrix.
  */
  const [loaded, setLoaded] = useState(false)
  const [pageNumber, setPageNumber] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [totalZones, setTotalZones] = useState(0)
  const [busy, setBusy] = useState(false)
  /*
  The stale-data mark, a decision of the Zones design.

  When a refresh failed this screen ALREADY kept the previous zones (see the
  `return` in `load`), and that is right: throwing them away would leave the user
  with nothing over a network error. What was missing is **saying so**. Without
  the mark, a ten-minute-old list reads exactly like a one-second-old one, and in
  a DNS console that means believing a state that no longer exists.

  It stores WHEN the last data was good, not just that there was some: the time is
  the useful half of the notice: "from a minute ago" and "from an hour ago" are
  answered differently.
  */
  const [lastGood, setLastGood] = useState<string | null>(null)
  const [stale, setStale] = useState(false)
  const [checkedOnes, setChecked] = useState<string[]>([])

  // The filters are form state: they do not apply until "Go" is pressed,
  // just like upstream, where `refreshZones` reads them at that moment.
  /* The bar's `?name=`, `?type=` and `?page=` (`lib/url-state.ts`) are the list a
     reload or a copied link lands on, applied as Go would apply them. */
  /* Coming back through the sidebar, the two fields are as they were typed, sent
     or not (for #46, `app/left-routes.ts`): upstream's tab is hidden, and its click
     runs `refreshZones(true)`, which reads the fields as they stand (`zone.js:663-664`). */
  const [left] = useState(() => leftScreen<{ name: string; type: string }>(LEFT_KEY))
  const [nameFilter, setNameFilter] = useState(() => left?.name ?? readParam(LIST_NAME) ?? '')
  const [typeFilter, setTypeFilter] = useState(() => left?.type ?? readParam(LIST_TYPE) ?? '')
  useEffect(() => {
    keepScreen(LEFT_KEY, { name: nameFilter, type: typeFilter })
  }, [nameFilter, typeFilter])
  /* The type the list on screen was loaded with: the summary's pressed chip. */
  const [appliedType, setAppliedType] = useState('')
  /* The name it was loaded with, and how many loads have landed: the view across
     nodes reads again with each one, with that name (deviation 33). */
  const [appliedName, setAppliedName] = useState('')
  const [loads, setLoads] = useState(0)

  /* This node or all of them, only where there is a cluster; without one the bar's
     `?view=` means nothing and the list is as it always was. */
  const withCluster = clusterInitialised && nodes.length > 0
  const [view, setView] = useState<'node' | 'all'>(() => (readParam(LIST_VIEW) === 'all' ? 'all' : 'node'))
  const across = withCluster && view === 'all'
  const acrossRef = useRef(across)
  acrossRef.current = across
  const [acrossFilter, setAcrossFilter] = useState<AcrossFilter>(() => readAcrossFilter(readParam(LIST_ACROSS)))
  const [acrossPage, setAcrossPage] = useState(() => Math.max(1, Number(readParam(LIST_ACROSS_PAGE) ?? '1') || 1))
  /* Remembered under upstream's key (zone.js:626-632). */
  const [perPage, setPerPage] = useState(() => readPerPage(ZONES_PER_PAGE_KEY, ZONES_PER_PAGE, 10))
  const [pageField, setPageField] = useState(() => readParam(LIST_PAGE) ?? '1')

  const nameRef = useRef<HTMLInputElement>(null)

  /*
  The summary reads every zone (`listAllZones`), so it is NOT read with every
  page or Go: only on an outside refresh (mount, a new node, a change made in a
  dialog: `refresh`) and after a change made from the list. It runs beside the paged read, and only the newest
  answer lands (`summarySeq`), so a slow answer for another node never paints
  over the current one.
  */
  const summaryWanted = useRef(true)
  const summarySeq = useRef(0)
  /* The paged read follows the same rule: only the newest load's answer lands. A
     refresh for a new node, Go, the pager or a summary chip can each start one with
     another in flight, and an older page must not paint over the one asked last. */
  const pageSeq = useRef(0)

  const load = useCallback(
    async (page: number, typeOverride?: string) => {
      const mine = ++pageSeq.current
      if (summaryWanted.current) {
        summaryWanted.current = false
        const seq = ++summarySeq.current
        void listAllZones(token, node).then((all) => {
          if (seq !== summarySeq.current) return
          /* A failed summary is not drawn: the cards would count another moment. */
          setAllZones(all)
        })
      }
      /* In the view across nodes the one-node page is not drawn: it is not read either
         (review of 2026-11-06). The across view reads again on the bump below. A
         one-node page still in flight lost its turn above and will not release
         `busy`, so this does. */
      if (acrossRef.current) {
        setBusy(false)
        setAppliedType(typeOverride ?? typeFilter)
        setAppliedName(nameFilter)
        setLoads((n) => n + 1)
        setLoaded(true)
        return
      }
      setBusy(true)
      const r = await listZones(token, {
        filterName: nameFilter,
        filterType: typeOverride ?? typeFilter,
        pageNumber: page,
        zonesPerPage: perPage,
        node,
      })
      if (mine !== pageSeq.current) return
      setBusy(false)

      if (r.kind !== 'ok') {
        /*
        A failure is reported ONCE, and who reports it depends on whether there
        was data.

        · **With previous data** the stale strip reports it, and it also says
          since when and offers to retry. The notice at the top keeps quiet: if
          both fired, the same failure would appear twice and the user would have
          to decide which of the two messages to read.
        · **With no previous data** there is nothing to go stale (marking it would
          promise an earlier list that does not exist), so it is a plain error and
          the notice reports it, which is what carries the server's message.
        */
        const hadData = lastGood != null
        setStale(hadData)
        if (!hadData) onNotice(noticeFromFailure(r))
        /* A first load that failed is no longer waiting: it has an answer, and it
           is a bad one. Leaving `loaded` false here would leave the screen saying
           "loading" over a failure that has already been reported. */
        setLoaded(true)
        return
      }

      const data = r.data
      setAppliedType(typeOverride ?? typeFilter)
      setAppliedName(nameFilter)
      setLoads((n) => n + 1)
      /* What is on screen goes to the bar, replacing the entry, as Blocking keeps
         its filter: the page (left out on 1) and the filters that were sent. */
      writeParams({
        [LIST_PAGE]: data.pageNumber > 1 ? String(data.pageNumber) : null,
        [LIST_NAME]: nameFilter,
        [LIST_TYPE]: typeOverride ?? typeFilter,
      })
      setStale(false)
      setLastGood(new Date().toISOString())
      setZones(data.zones)
      setLoaded(true)
      setPageNumber(data.pageNumber)
      setTotalPages(data.totalPages)
      setTotalZones(data.totalZones)
      setPageField(String(data.pageNumber))
      // `chkZonesTableCheckAll` is unchecked on every refresh (zone.js:938).
      setChecked([])
      nameRef.current?.focus()
    },
    [token, node, nameFilter, typeFilter, perPage, onNotice, lastGood],
  )

  /*
  On mount and when something from outside asks for a re-read. The filters do
  NOT trigger a reload on their own: "Go" has to be pressed, just like upstream,
  where `refreshZones` reads them at that moment. That is why `load` goes by
  ref and not in the dependencies: were it there, typing in the filter would
  reload the list.
  */
  const loadRef = useRef(load)
  useEffect(() => {
    loadRef.current = load
  }, [load])
  /*
  A refresh (after a change, or a new node) asks for the page in the Page Number
  field, as `refreshZones()` with no page does (zone.js:666-670). The field holds
  the page on screen once a load lands (zone.js:938), so the list stays where it
  was; on mount it says 1.
  */
  const pageFieldRef = useRef(pageField)
  useEffect(() => {
    pageFieldRef.current = pageField
  }, [pageField])
  useEffect(() => {
    summaryWanted.current = true
    const n = Number(pageFieldRef.current)
    void loadRef.current(pageFieldRef.current === '' || Number.isNaN(n) ? 1 : n)
  }, [refresh])

  function goTo(page: number) {
    void load(page)
  }

  function applyFilters() {
    const n = Number(pageField)
    void load(pageField === '' || Number.isNaN(n) ? 1 : n)
  }

  /** Runs a mutation and refreshes, with upstream's literal alert. */
  async function mutate(
    fn: () => Promise<{ kind: string; message?: string }>,
    success: Notice,
  ) {
    setBusy(true)
    const outcome = await fn()
    setBusy(false)

    if (outcome.kind !== 'ok') {
      onNotice(noticeFromFailure(outcome))
      return
    }
    summaryWanted.current = true
    await load(pageNumber)
    onNotice(success)
  }

  function enable(z: Zone) {
    const name = z.name === '' ? '.' : z.name
    void mutate(() => enableZone(token, name, node), {
      type: 'success',
      title: 'Zone Enabled!',
      text: `Zone '${name}' was enabled successfully.`,
    })
  }

  function disable(z: Zone) {
    const name = z.name === '' ? '.' : z.name
    onConfirm({
      title: 'Disable Zone',
      text: `Are you sure you want to disable the zone '${name}'?`,
      label: 'Disable',
      action: () =>
        mutate(() => disableZone(token, name, node), {
          type: 'success',
          title: 'Zone Disabled!',
          text: `Zone '${name}' was disabled successfully.`,
        }),
    })
  }

  function remove(z: Zone) {
    const name = z.name === '' ? '.' : z.name
    onConfirm({
      title: 'Delete Zone',
      text: `Are you sure you want to permanently delete the zone '${name}' and all its records?`,
      label: 'Delete',
      danger: true,
      action: () =>
        mutate(() => deleteZone(token, name, node), {
          type: 'success',
          title: 'Zone Deleted!',
          text: `Zone '${name}' was deleted successfully.`,
        }),
    })
  }

  function resync(z: Zone) {
    const name = z.name === '' ? '.' : z.name
    // Two different texts: the secondary talks about AXFR and the rest about refresh.
    const text =
      z.type === 'Secondary'
        ? `The resync action will perform a full zone transfer (AXFR). You will need to check the logs to confirm if the resync action was successful.\n\nAre you sure you want to resync the '${name}' zone?`
        : `The resync action will perform a full zone refresh. You will need to check the logs to confirm if the resync action was successful.\n\nAre you sure you want to resync the '${name}' zone?`

    onConfirm({
      title: 'Resync Zone',
      text,
      label: 'Resync',
      action: () =>
        mutate(() => resyncZone(token, name, node), {
          type: 'success',
          title: 'Resync Triggered!',
          text: `Zone '${name}' resync was triggered successfully. Please check the Logs for confirmation.`,
        }),
    })
  }

  async function runExport(z: Zone) {
    const name = z.name === '' ? '.' : z.name
    const r = await exportZone(token, name, node)
    if (!r.ok) return
    onNotice({ type: 'success', title: 'Zone Exported!', text: 'Zone file was exported successfully.' })
  }

  /* Only reachable with something ticked: the button is disabled otherwise (the
     selection bar's comment, below), so upstream's `Missing!` alert for an empty
     selection has no path left to it. */
  function deleteChecked() {
    const list = zones
      .filter((z) => checkedOnes.includes(z.name))
      .map((z) => (z.nameIdn == null ? (z.name === '' ? '.' : z.name) : `${z.nameIdn} (${z.name})`))

    onConfirm({
      title: 'Delete Zones',
      text: `Are you sure you want to permanently delete the following zones and all of their records?\n\n${list.join('\n')}`,
      label: 'Delete',
      danger: true,
      action: async () => {
        setBusy(true)
        const outcome = await deleteZones(token, checkedOnes, node)
        setBusy(false)

        if (outcome.kind !== 'ok') {
          onNotice(noticeFromFailure(outcome))
          return
        }

        await load(pageNumber)

        const failures = Object.keys(outcome.data.response.failed ?? {}).length
        if (failures === 0) {
          onNotice({
            type: 'success',
            title: 'Zones Deleted!',
            text: 'All selected zones were deleted successfully.',
          })
        } else {
          const total = (outcome.data.response.deleted?.length ?? 0) + failures
          onNotice({
            type: 'warning',
            title: 'Failed To Deleted!',
            text: `A total of ${failures} zone(s) of the selected ${total} zone(s) failed to delete. Please check error logs for more details.`,
          })
        }
      },
    })
  }

  const firstRow = (pageNumber - 1) * perPage + 1
  const state = statusText(firstRow, zones.length, totalZones, pageNumber, totalPages, 'zones')
  const pg = pageWindow(pageNumber, totalPages)
  const { rows: visibleZones, sort, toggle } = useSort(KEYS, zones)

  const allChecked = zones.length > 0 && checkedOnes.length === zones.length
  /*
  The Expiry column only when a zone on this page has an expiry (2026-11-05).
  Only secondary and stub zones carry one, so on most servers it was a column
  blank from top to bottom, taking width from the zone's name. When it shows it
  is the same column, and it sorts the same way.
  */
  const withExpiry = zones.some((z) => z.expiry != null)

  // The last page is asked for with -1: the server works it out itself.
  const pagination = <Pagination window={pg} current={pageNumber} last={-1} onGoTo={goTo} />

  function chooseView(v: 'node' | 'all') {
    setView(v)
    setAcrossPage(1)
    setAcrossFilter('all')
    writeParams({ [LIST_VIEW]: v === 'all' ? 'all' : null, [LIST_ACROSS]: null, [LIST_ACROSS_PAGE]: null })
    /* Back on this node, its page is read now: the across view did not read it. */
    if (v === 'node') {
      acrossRef.current = false
      void load(1)
    }
  }

  /* This node or every node, first in the toolbar (deviation 33). Drawn only with
     a cluster, so a single server's toolbar is the one it always had. */
  const viewToggle = withCluster ? (
    <Segmented
      compact
      label="Zones view"
      options={[
        { id: 'node', label: 'This node' },
        { id: 'all', label: 'All nodes' },
      ]}
      active={across ? 'all' : 'node'}
      onChoose={chooseView}
    />
  ) : null

  const nameField = (
    <Grow>
      <Field inline label="Name">
        {(id) => (
          <Input
            id={id}
            ref={nameRef}
            search
            placeholder="abc or a* or *b* or a?c"
            value={nameFilter}
            onChange={(e) => setNameFilter(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && applyFilters()}
          />
        )}
      </Field>
    </Grow>
  )

  /* The quick add of a host record (deviation 34), a band of the toolbar in both
     views. It matches the name against every zone of this node (the summary's
     read), or the page on screen while that read has not landed. */
  const quickAdd = (
    <QuickAdd
      token={token}
      node={node}
      zones={allZones ?? zones}
      canModify={canModify}
      defaultRecordTtl={defaultRecordTtl}
      onNotice={onNotice}
      onAdded={() => {
        summaryWanted.current = true
        return load(pageNumber)
      }}
      onOpenZone={onOpen}
      onAddZone={onAdd}
    />
  )

  return (
    <>
      <SectionHeader
        title="Zones"
        actions={<><Button lead="add" variant="primary" disabled={!canModify || busy} onClick={onAdd}>
            Add Zone
          </Button></>}
      />

      {allZones != null && !across && (
        <ZoneSummary
          zones={allZones}
          activeType={appliedType}
          onType={(t) => {
            setTypeFilter(t)
            void load(1, t)
          }}
        />
      )}

      {/*
      The stale-data strip. It goes ABOVE the table and not inside it: what has
      gone stale is the whole list, not a row.

      The literals are the same ones the Dashboard design uses
      (`Last good data: …` and `Retry`) on purpose: it is the SAME object on two
      screens, and the design rule is that the same thing is drawn the same way
      everywhere. The Zones design fixes that the strip carries the time and the
      `Retry`, but not its wording; inventing a second one here is how two consoles end up inside one.
      */}
      {stale && <StaleData since={lastGood} onRetry={() => void load(pageNumber)} />}

      {/*
      The list, its toolbar and its foot as one card (`ui/DataTable`, 2026-11-05).
      The selection's count and its verb sit at the toolbar's end: see below.
      */}
      {across ? (
        <AcrossNodes
          token={token}
          nodes={nodes}
          filterName={appliedName}
          reload={loads}
          filter={acrossFilter}
          onFilter={(f) => {
            setAcrossFilter(f)
            setAcrossPage(1)
            writeParams({ [LIST_ACROSS]: f === 'all' ? null : f, [LIST_ACROSS_PAGE]: null })
          }}
          page={acrossPage}
          onPage={(n) => {
            setAcrossPage(n)
            writeParams({ [LIST_ACROSS_PAGE]: n > 1 ? String(n) : null })
          }}
          perPage={perPage}
          onOpen={onOpen}
          toolbar={
            <>
              {viewToggle}
              {nameField}
              <Button variant="primary" disabled={busy} onClick={applyFilters}>
                Go
              </Button>
            </>
          }
          band={quickAdd}
        />
      ) : (
      <DataTable
        toolbar={
          <>
            {viewToggle}
            {nameField}
            <div className={styles.filterMedium}>
              <Field inline label="Type">
                {(id) => (
                  <Select id={id} value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
                    <option value="" />
                    {ZONE_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
            </div>
            <Button variant="primary" disabled={busy} onClick={applyFilters}>
              Go
            </Button>
      
          {/*
          The selection bar: what is selected, and the verb that acts on it.

          `Delete Zones` used to live in the header, next to `Add Zone`, and the
          Zones design moved it here and said why: **the button
          lives glued to the number that says how much it acts on**. Up there it read
          like a screen-level action, next to the one that creates a zone, and nothing
          said it worked on the ticked rows.

          The bar is ALWAYS drawn, and the button in it is disabled until a zone is
          ticked (Adrián's decision, 2026-11-05; a deliberate deviation in
          CONVENTIONS.md). Upstream keeps it enabled and answers a click on an empty
          selection with an `alert()`, `Please select one or more zones to delete.`
          (zone.js:1139 on upstream master). This console used to replicate that,
          but a verb glued to the count it acts on can say "nothing to act on" by
          itself, without making you click to be told. Disabled and not hidden, as everywhere here: a bar
          that only appeared with a selection would hide where the verb lives.

          The select-all checkbox is NOT repeated here. The drawing has one in the bar
          and another in the table header; two controls doing the same thing is what
          this console removes everywhere else, and the table's is the one the rows
          align with.
          */}
            <End>
              {/* The status above the table as well as under it, as upstream draws
                  it (zone.js:923); the selection's count while rows are ticked. */}
              {loaded && (
                <span>
                  {checkedOnes.length === 0 ? state : `${checkedOnes.length} of ${zones.length} zones selected`}
                </span>
              )}
              <Button lead="trash" variant="danger" disabled={!canDelete || busy || checkedOnes.length === 0} onClick={deleteChecked}>
                Delete Zones
              </Button>
            </End>
            {quickAdd}
          </>
        }
        foot={
          loaded ? (
            <DataFoot count={state}>
              <div className={styles.pageField}>
                <Field inline label="Page Number">
                  {(id) => (
                    <Input
                      id={id}
                      mono
                      value={pageField}
                      onChange={(e) => setPageField(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && applyFilters()}
                    />
                  )}
                </Field>
              </div>
              <div className={styles.perPage}>
                <Field inline label="Zones Per Page">
                  {(id) => (
                    <Select id={id} value={String(perPage)} onChange={(e) => {
                      const n = Number(e.target.value)
                      writePerPage(ZONES_PER_PAGE_KEY, n)
                      setPerPage(n)
                    }}>
                      {ZONES_PER_PAGE.map((n) => (
                        <option key={n} value={n}>
                          {n}
                        </option>
                      ))}
                    </Select>
                  )}
                </Field>
              </div>
              {pagination}
            </DataFoot>
          ) : undefined
        }
      >
        {!loaded ? (
          <Loading />
        ) : (
          <Table
            stack
            /* `tableClass` and not `className`: the first reaches the `<table>` and
               the second stays on the wrapper, which has no border. Measured: with
               `className` the `--dan` border did not appear. */
            tableClass={stale ? styles.stale : undefined}
            header={
              <>
                {/* The checkbox is 18 px; it is pressed from anywhere in its cell. */}
                <th style={{ width: 38 }} className={tbl.checkCell}>
                  <label>
                    <input
                      disabled={stale}
                      type="checkbox"
                      aria-label="Select all zones"
                      checked={allChecked}
                      onChange={(e) => setChecked(e.target.checked ? zones.map((z) => z.name) : [])}
                    />
                  </label>
                </th>
                <th style={{ width: 34 }}>#</th>
                <Th field="zone" sort={sort} onSort={toggle}>Zone</Th>
                <Th field="type" sort={sort} onSort={toggle} style={{ width: 120 }}>Type</Th>
                <Th field="dnssec" sort={sort} onSort={toggle} style={{ width: 90 }}>DNSSEC</Th>
                <Th field="status" sort={sort} onSort={toggle} style={{ width: 120 }}>Status</Th>
                <Th
                  field="serial"
                  sort={sort}
                  onSort={toggle}
                  style={{ width: 110, textAlign: 'right' }}
                >
                  Serial
                </Th>
                {withExpiry && <Th field="expiry" sort={sort} onSort={toggle} style={{ width: 140 }}>Expiry</Th>}
                <Th field="modified" sort={sort} onSort={toggle} style={{ width: 150 }}>
                  Last Modified
                </Th>
                {/* One `⋮` per row, as upstream has it (zone.js:828): the menu
                    carries every action, Enable or Disable and Zone Options
                    included. */}
                <th style={{ width: 52 }} />
              </>
            }
          >
            {visibleZones.length === 0 ? (
              <tr>
                <td colSpan={withExpiry ? 10 : 9} className={tbl.noRows}>
                  No Zone Found
                </td>
              </tr>
            ) : (
              visibleZones.map((z, i) => (
                <ZoneRow
                  key={z.name}
                  zone={z}
                  index={firstRow + i}
                  withExpiry={withExpiry}
                  checked={checkedOnes.includes(z.name)}
                  stale={stale}
                  busy={busy}
                  canModify={canModify}
                  canDelete={canDelete}
                  onCheck={(v) =>
                    setChecked((m) => (v ? [...m, z.name] : m.filter((n) => n !== z.name)))
                  }
                  onOpen={onOpen}
                  onEditZoneFile={onEditZoneFile}
                  onEnable={enable}
                  onDisable={disable}
                  onDelete={remove}
                  onResync={resync}
                  onImport={onImport}
                  onExport={runExport}
                  onConvert={onConvert}
                  onClone={onClone}
                  onPermissions={onPermissions}
                  onOptions={onOptions}
                />
              ))
            )}
          </Table>
        )}
      </DataTable>
      )}
    </>
  )
}

interface RowProps {
  zone: Zone
  index: number
  withExpiry: boolean
  checked: boolean
  /** With stale data the row is not selectable. */
  stale: boolean
  busy: boolean
  canModify: boolean
  canDelete: boolean
  onCheck: (v: boolean) => void
  onOpen: (zone: string) => void
  onEditZoneFile: (zone: string) => void
  onEnable: (z: Zone) => void
  onDisable: (z: Zone) => void
  onDelete: (z: Zone) => void
  onResync: (z: Zone) => void
  onImport: (zone: string) => void
  onExport: (z: Zone) => void
  onConvert: (zone: string, type: string) => void
  onClone: (zone: string) => void
  onPermissions: (zone: string) => void
  onOptions: (zone: string) => void
}

/*
What each column sorts by is what you see, as upstream
(`sortTable('tableZonesBody', 1..8)`), compared the way `useSort` compares it
(deviation 48): `Serial` as a number, the dates by their drawn text.
*/
const KEYS: Keys<Zone> = {
  zone: (z) => zoneNameOf(z),
  type: (z) => typeLabel(z.type),
  dnssec: (z) =>
    z.dnssecStatus === 'SignedWithNSEC' || z.dnssecStatus === 'SignedWithNSEC3'
      ? z.hasDnssecPrivateKeys
        ? 'Signed'
        : 'Signed, no keys'
      : 'Unsigned',
  status: (z) => zoneState(z),
  serial: (z) => z.soaSerial,
  expiry: (z) => date(z.expiry),
  modified: (z) => date(z.lastModified),
}

function ZoneRow(p: RowProps) {
  const { zone: z } = p
  const name = z.name === '' ? '.' : z.name
  const state = zoneState(z)
  const signed = z.dnssecStatus === 'SignedWithNSEC' || z.dnssecStatus === 'SignedWithNSEC3'

  const stateTone: TagTone =
    state === 'Enabled'
      ? 'ok'
      : state === 'Expired' || state === 'Validation Failed'
        ? 'dan'
        : state === 'Sync Failed' || state === 'Notify Failed'
          ? 'warn'
          : 'neutral'

  /*
  The tag under the zone's name, as upstream draws it (zone.js:796-809): the
  catalog the zone is a member of, in grey; or, when the zone IS a catalog, its own
  name in blue (`label-info`). An earlier version dropped the second as an
  addition of ours: it is upstream's, and it is back. Both are names, not states,
  so they keep the pill (`pill`) instead of the dot a state takes.
  */
  const catalogLabel =
    z.catalog != null
      ? { text: z.catalog, tone: 'neutral' as TagTone }
      : z.type === 'Catalog' || z.type === 'SecondaryCatalog'
        ? { text: name, tone: 'info' as TagTone }
        : null

  return (
    <tr>
      <td className={tbl.checkCell}>
        <label>
          <input
            type="checkbox"
            aria-label={`Select ${name}`}
            /* With stale data there is no selecting: acting in bulk on a list
               that no longer reflects the server is how the wrong zone gets
               deleted. */
            disabled={p.stale}
            checked={p.checked}
            onChange={(e) => p.onCheck(e.target.checked)}
          />
        </label>
      </td>
      <td className={`${styles.num2} ${tbl.number}`}>{p.index}</td>
      {/* The monospacing goes on the CELL and the button inherits it: the
          shared class says `font-family: inherit` precisely for this, and putting
          it on the button depended on which module was emitted last. */}
      <td className={`${tbl.stacked} ${tbl.lead} ${styles.zoneCell}`}>
        <button
          type="button"
          className={`${styles.zoneLink} ${tbl.entity}`}
          onClick={() => p.onOpen(name)}
        >
          <DomainName name={zoneNameOf(z)} />
        </button>
        {catalogLabel && (
          <div className={styles.tags}>
            <Tag tone={catalogLabel.tone} pill>{catalogLabel.text}</Tag>
          </div>
        )}
      </td>
      {/* The type goes as text and not as a capsule: with Type, DNSSEC and
          Status all in capsules, three consecutive columns of pills read as a
          single smear and none of the three stood out. */}
      <td className={tbl.meta}>
        <span className={styles.ztype}>
          <span className={styles.zdot} style={{ background: zoneColour(z.type) }} />
          {typeLabel(z.type)}
        </span>
      </td>
      <td>
        {/*
        Upstream leaves the cell EMPTY when the zone is not signed
        (zone.js:721-731), and a blank cell does not say "unsigned": it says "I
        do not know" or "it has not loaded". With 240 zones paginated ten at a
        time, "which ones do I still have to sign" could only be answered from
        the API.

        The three states are said with three different texts, not with the same
        text in two colours: without private keys the zone is signed but this
        server cannot re-sign it, which is not the same as being signed.
        */}
        {!signed ? (
          <span className={styles.quiet}>Unsigned</span>
        ) : z.hasDnssecPrivateKeys ? (
          <Tag tone="info">Signed</Tag>
        ) : (
          <Tag>Signed, no keys</Tag>
        )}
      </td>
      <td>
        <Tag tone={stateTone}>{state}</Tag>
      </td>
      <td className={`${styles.mono} ${styles.serial}`}>{z.soaSerial ?? ' '}</td>
      {p.withExpiry && <td className={styles.mono}>{date(z.expiry)}</td>}
      <td className={`${styles.mono} ${tbl.meta}`}>{date(z.lastModified)}</td>
      <td className={tbl.actionsCell}>
        <div className={tbl.actions}>
          <Menu label={`Actions for ${name}`}>
            {(close) => (
              <>
                {/*
                Up to eleven entries in upstream's order (zone.js:827-890 on
                upstream master), cut into five groups by what they act on:
                opening the zone, its state, its data going in and out, who may
                touch it and how it behaves, and the one with no undo. Upstream
                draws only the last divider (zone.js:889); the groups follow its
                sequence instead of reordering it, so nothing moves from where
                upstream puts it, and a group the zone's type leaves empty takes
                its separator with it (ui/Menu, `Separator`).
                */}
                {/* v15.5 splits the first entry by type (zone.js:829-839 in
                    v15.5.1): a zone whose records you can edit gets "Edit
                    Zone" and "Edit Zone File"; any other gets "View Zone",
                    which opens the same screen. */}
                {EDITABLE.includes(z.type) ? (
                  <>
                    <MenuItem icon="edit" onClick={() => { close(); p.onOpen(name) }}>
                      Edit Zone
                    </MenuItem>
                    <MenuItem icon="file" onClick={() => { close(); p.onEditZoneFile(name) }}>
                      Edit Zone File
                    </MenuItem>
                  </>
                ) : (
                  <MenuItem icon="eye" onClick={() => { close(); p.onOpen(name) }}>
                    View Zone
                  </MenuItem>
                )}
                <Separator />
                {/* Upstream's literals: "Enable" and "Disable", not "… Zone"
                    (zone.js:841-842). */}
                {z.disabled ? (
                  <MenuItem icon="power" disabled={!p.canModify || p.busy} onClick={() => { close(); p.onEnable(z) }}>
                    Enable
                  </MenuItem>
                ) : (
                  <MenuItem icon="power" disabled={!p.canModify || p.busy} onClick={() => { close(); p.onDisable(z) }}>
                    Disable
                  </MenuItem>
                )}
                {RESYNC.includes(z.type) && (
                  <MenuItem icon="refresh" disabled={!p.canModify} onClick={() => { close(); p.onResync(z) }}>
                    Resync
                  </MenuItem>
                )}
                <Separator />
                {IMPORT.includes(z.type) && (
                  <MenuItem icon="upload" disabled={!p.canModify} onClick={() => { close(); p.onImport(name) }}>
                    Import Zone
                  </MenuItem>
                )}
                {EXPORT.includes(z.type) && (
                  <MenuItem icon="download" onClick={() => { close(); void p.onExport(z) }}>
                    Export Zone
                  </MenuItem>
                )}
                {CONVERT.includes(z.type) && (
                  <MenuItem icon="convert" disabled={!p.canModify} onClick={() => { close(); p.onConvert(name, z.type) }}>
                    Convert Zone
                  </MenuItem>
                )}
                {CLONE.includes(z.type) && (
                  <MenuItem icon="copy" disabled={!p.canModify} onClick={() => { close(); p.onClone(name) }}>
                    Clone Zone
                  </MenuItem>
                )}
                <Separator />
                <MenuItem icon="admin" onClick={() => { close(); p.onPermissions(name) }}>
                  Permissions
                </MenuItem>
                {WITH_OPTIONS.includes(z.type) && (
                  <MenuItem icon="settings" disabled={!p.canModify || p.busy} onClick={() => { close(); p.onOptions(name) }}>
                    Zone Options
                  </MenuItem>
                )}
                {/*
                Delete goes back into the menu, and this time with a reason. It
                was in the row so it would cost one click just as on the zone's
                own screen, but a detail screen is not a row: there you act on
                ONE object you are looking at, and here on one of two hundred and
                forty, with "Disable" right next to it and with no undo anywhere
                in this console.
                */}
                <Separator />
                <MenuItem icon="trash" tone="danger" disabled={!p.canDelete} onClick={() => { close(); p.onDelete(z) }}>
                  Delete Zone
                </MenuItem>
              </>
            )}
          </Menu>
        </div>
      </td>
    </tr>
  )
}
