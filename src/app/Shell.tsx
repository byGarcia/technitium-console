import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ADVANCED_BLOCKING_DETAIL, visibleSections, visibleSubs, type Permission, type Section } from './sections'
import { useAllNavMarks } from './nav-marks'
import { toSlug } from './slug'
import { leftSearch, leftSub, rememberHere } from './left-routes'
import text from '../ui/text.module.css'
import { toTrail, writeRoute, readRoute, translateLegacyRoute, plainClick } from './route'
import { ChangePassword } from '../screens/modals/ChangePassword'
import { ChangeTheme } from '../screens/modals/ChangeTheme'
import { ChangeTimezone } from '../screens/modals/ChangeTimezone'
import { useTimezone } from '../lib/timezone'
import { Configure2FA } from '../screens/modals/Configure2FA'
import { CreateApiToken } from '../screens/modals/CreateApiToken'
import { Profile } from '../screens/profile/Profile'
import { Dashboard } from '../screens/dashboard/Dashboard'
import { Clients } from '../screens/clients/Clients'
import { DnsClient } from '../screens/dnsclient/DnsClient'
import { About } from '../screens/about/About'
import { Apps } from '../screens/apps/Apps'
import { AdvancedBlocking } from '../screens/apps/advanced-blocking/AdvancedBlocking'
import { Cache } from '../screens/lists/Lists'
import { Blocking } from '../screens/blocking/Blocking'
import { MENU_TABS, Settings, type RecordSettings, type ServerInfo } from '../screens/settings/Settings'
import { Zones } from '../screens/zones/Zones'
import { Dhcp } from '../screens/dhcp/Dhcp'
import { Logs } from '../screens/logs/Logs'
import { Admin } from '../screens/admin/Admin'
import { SlotProvider } from './ChromeSlot'
import {
  HandoffContext,
  targetNode,
  type DnsClientRequest,
  type Handoff,
  type QueryLogsRequest,
} from './handoff'
import styles from './Shell.module.css'
import { Icon, type IconName } from '../ui/Icon'
import { Menu, MenuItem, Separator } from '../ui/Menu'
import { ThisServerName } from '../ui/ClusterNodeSelect'
import { FooterLinks } from '../ui/FooterLinks'
import { Versions } from './Versions'
import { useDrawerFocus } from './drawer-focus'
import { RailEntry } from './RailEntry'
import { readSidebarCollapsed, writeSidebarCollapsed } from './sidebar'
import { useTooltip } from '../ui/Tooltip'
import { useMedia } from '../lib/use-media'
import { CommandPalette, PALETTE_KEYS } from './palette/CommandPalette'
import { accountItems, actionItems, pageItems, zoneItem, type PaletteItem, type Target } from './palette/items'
import { listAllZones } from '../api/zones'
import { useTheme } from '../theme/useTheme'
import { BrandMark } from './BrandMark'
import { BlockingMark, BlockingWords } from './BlockingMark'
import { useBlockingMark } from '../screens/blocking/blocking-state'
import { Confirm } from '../ui/Confirm'
import { guardedLeave } from './leave-guard'
import { LeaveConfirm } from './LeaveConfirm'
import { Notifier } from '../ui/Notifier'
import type { Notice } from '../lib/notice'
import {
  silenceUpdateNotification,
  unsilenceUpdateNotification,
  updateNotificationSilenced,
} from '../api/user'

type ModalId = 'password' | 'twofa' | 'token' | 'theme' | 'timezone'

/** One glyph per section. No icon dependency: the server's CSP does not allow a
 *  CDN and an icon font would have to ship as a file in www/. */
/* The section icons live in `ui/Icon`, drawn; here we only say which one each
   section carries. Blocking carries Blocked's: it is the section that took its place. */
/*
The sidebar, by what you came to do (2026-11-06, CONVENTIONS.md deviation 24).

It was upstream's flat order in three unnamed groups. Now each group carries a
short heading (`Monitoring`, `DNS`, `Network`, `Tools`, `System`, OURS), and the sections with
screens of their own unfold them right here, under the open section: Blocking,
DHCP and Administration. Their sub-tabs under the title are gone, so a screen is
one click from anywhere and the page starts with its content. Logs is two entries
under Monitoring, after Clients, Query Logs first: they are two different tools, and Query Logs
is the one opened every day. Settings keeps its own menu beside the form (nine panes and a search do
not fit a sidebar), so it unfolds nothing here.
*/
interface NavEntry {
  section: string
  /** An entry that is one sub-section of its section (Logs' two). */
  sub?: string
}
const NAV: { heading: string | null; entries: NavEntry[] }[] = [
  { heading: null, entries: [{ section: 'dashboard' }] },
  { heading: 'Monitoring', entries: [{ section: 'clients' }, { section: 'logs', sub: 'Query Logs' }, { section: 'logs', sub: 'View Logs' }] },
  { heading: 'DNS', entries: [{ section: 'zones' }, { section: 'cache' }, { section: 'blocking' }] },
  { heading: 'Network', entries: [{ section: 'dhcp' }] },
  { heading: 'Tools', entries: [{ section: 'dnsclient' }] },
  { heading: 'System', entries: [{ section: 'settings' }, { section: 'apps' }, { section: 'admin' }, { section: 'about' }] },
]
/** The sections whose sub-sections unfold in the sidebar. */
const UNFOLDS = new Set(['blocking', 'dhcp', 'admin'])

const ICONS: Record<string, IconName> = {
  dashboard: 'dashboard', clients: 'clients', zones: 'zones', cache: 'cache', blocking: 'blocked',
  apps: 'apps', dnsclient: 'dnsclient', settings: 'settings',
  dhcp: 'dhcp', admin: 'admin', logs: 'logs', about: 'about',
}
/* Logs' two entries: the query search, and the server's log files. */
const SUB_ICONS: Partial<Record<string, IconName>> = { 'Query Logs': 'search', 'View Logs': 'file' }

export interface ShellSession {
  token: string
  displayName: string
  username: string
  /** `Local`, `RemoteSSO` or `RemoteLDAP` since v15.5 (flat in `user/session/get`
   *  and `user/login`, WebServiceAuthApi.cs:74). */
  type?: string
  /** Obsolete since v15.5 (line 75): still sent, no longer read. */
  isSsoUser?: boolean
  /** Omitted for a `RemoteSSO` user (lines 77-82). */
  totpEnabled?: boolean
  info?: {
    version: string
    uptimestamp: string
    dnsServerDomain: string
    permissions?: Record<string, Permission>
    clusterInitialized?: boolean
    /** Only on an initialised cluster (WebServiceAuthApi.cs:104-106). */
    clusterDomain?: string
    clusterNodes?: { name: string; type: string }[]
    /* The record defaults the zone forms show (WebServiceAuthApi.cs:96-100). */
    defaultRecordTtl?: number
    defaultNsRecordTtl?: number
    defaultSoaRecordTtl?: number
    useSoaSerialDateScheme?: boolean
    dnssecValidation?: boolean
  }
}

export function Shell({
  session,
  onLogout,
  forcePasswordChange = false,
}: {
  session: ShellSession
  onLogout: () => void
  /** A factory-credentials login: Change Password opens at once with `admin` filled in (auth.js:283-284). */
  forcePasswordChange?: boolean
}) {
  /* Subscribed so that a new display time zone renders the shell again, and with
     it the dates of screens that read the zone without subscribing themselves. */
  useTimezone()
  const permissions = session.info?.permissions
  // Memoised: if it is recreated on every render, the `hashchange` resubscribes on each.
  const sections = useMemo(() => visibleSections(permissions), [permissions])
  /* The starting section comes from the address bar if it carries one, and only
     if not, from the first visible one. See `app/route.ts` for the reasoning. */
  /* Read once, on mount. `/allowed/` and `/blocked/` are Blocking's Rules tab now:
     the bar is rewritten (`replaceState`) before the route is read, here in the
     initialiser and not in the render body, so the side effect runs once; see
     `app/route.ts`. */
  const [initialRoute] = useState(() => {
    translateLegacyRoute()
    return readRoute(sections)
  })
  const [active, setActive] = useState(() => initialRoute?.section ?? sections[0]?.id ?? 'about')
  const [drawer, setDrawer] = useState(false)
  /* Below 900 px the side panel is a drawer (Shell.module.css). Closed, it is off
     screen and `inert`, so Tab does not walk links nobody can see; going wide
     closes it, so a drawer left open does not keep the focus in the side panel. */
  const narrow = useMedia('(max-width: 900px)')
  const drawerRef = useRef<HTMLElement>(null)
  const menuButtonRef = useRef<HTMLButtonElement>(null)
  const closeDrawer = useCallback(() => setDrawer(false), [])
  useDrawerFocus(drawer, closeDrawer, drawerRef, menuButtonRef)
  const [wasNarrow, setWasNarrow] = useState(narrow)
  if (narrow !== wasNarrow) {
    setWasNarrow(narrow)
    if (!narrow) setDrawer(false)
  }
  /*
  The sidebar collapsed to its rail (issue #53, deviation 61): the user's choice, kept
  by this browser. Only on a wide screen: below 900 px the sidebar is a drawer that is
  already out of the way, so the choice waits there and comes back when the window
  widens again.
  */
  const [collapsed, setCollapsed] = useState(readSidebarCollapsed)
  const rail = collapsed && !narrow
  const setSidebar = useCallback((value: boolean) => {
    setCollapsed(value)
    writeSidebarCollapsed(value)
  }, [])
  const edgeRef = useRef<HTMLButtonElement>(null)
  const edgeLabel = rail ? 'Expand sidebar' : 'Collapse sidebar'
  /* Shut from the click until the focus leaves: the handle travels with the edge, and a
     label left open would stay where the handle was. */
  const [edgeQuiet, setEdgeQuiet] = useState(false)
  const edgeTip = useTooltip({ text: edgeLabel, placement: 'right', anchor: edgeRef, describe: false, off: edgeQuiet })
  const findRef = useRef<HTMLButtonElement>(null)
  const findTip = useTooltip({ text: `Search or jump to… (${PALETTE_KEYS})`, placement: 'right', anchor: findRef, describe: false })
  const serverRef = useRef<HTMLDivElement>(null)
  const [modal, setModal] = useState<ModalId | null>(forcePasswordChange ? 'password' : null)
  /* The factory password travels only with the opening the login caused; from the
     user menu `showChangePasswordModal()` is called with nothing (main.js). */
  const [forcedCurrentPassword, setForcedCurrentPassword] = useState<string | undefined>(
    forcePasswordChange ? 'admin' : undefined,
  )
  const [sub, setSub] = useState<string | null>(initialRoute?.sub ?? null)
  const [displayName, setDisplayName] = useState(session.displayName)
  const [totpEnabled, setTotpEnabled] = useState(session.totpEnabled ?? false)
  /* Bumped when an account dialog changes what My Profile shows (2FA, a new
     token), so the page reads `user/profile/get` again (deviation 21). */
  const [accountRevision, setAccountRevision] = useState(0)

  /*
  Silencing the update notice (`main.js:702-732`), which this console could read
  and not write: `checkForUpdate` already refused to call the endpoint while the
  preference was on, but nothing could ever turn it on, so the branch was
  unreachable and the user had no way to stop being told. Restored on 2026-09-04,
  checking About against upstream.

  It is a per-browser preference and not a server setting, which is why it lives
  in `localStorage` and why silencing it on your laptop does not silence it
  anywhere else.
  */
  const [silenced, setSilenced] = useState(() => updateNotificationSilenced())
  const [askSilence, setAskSilence] = useState(false)
  const [chromeNotice, setChromeNotice] = useState<Notice | null>(null)
  /*
  Once hidden in a session, the mark does not come back, and that is upstream's
  behaviour, not an oversight of ours: `disableUpdateNotification` calls
  `$("#lnkUpdateAvailable").hide()` and `enableUpdateNotification` never shows it
  again. You get the notice back by logging in again. Replicated as it stands, the
  same way `Quick Add`'s substring comparison is.
  */
  const [markHidden, setMarkHidden] = useState(false)

  function silence() {
    setAskSilence(false)
    silenceUpdateNotification()
    setSilenced(true)
    setMarkHidden(true)
    setChromeNotice({
      type: 'success',
      title: 'Notification Disabled!',
      text: 'Update notification was disabled successfully.',
    })
  }

  /* Enabling does NOT re-check, exactly as upstream: it writes the preference and
     says so. The next check is the next login. */
  function unsilence() {
    unsilenceUpdateNotification()
    setSilenced(false)
    setChromeNotice({
      type: 'success',
      title: 'Notification Enabled!',
      text: 'Update notification was enabled successfully.',
    })
  }

  function open(id: ModalId) {
    setModal(id)
  }

  /*
  `sessionData.info` is not fixed at login upstream: every load of this server's
  settings, and every save or restore of them, rewrites its domain, version and
  start time and redraws the tab title, the header and About
  (`updateDnsSettingsDataAndGui`, main.js:1158-1166). Settings reports them here.
  */
  const [serverInfo, setServerInfo] = useState<ServerInfo | null>(null)
  /* The record defaults, from login until Settings loads them again
     (main.js:1194-1196 and 1228). */
  const [recordSettings, setRecordSettings] = useState<RecordSettings | null>(null)
  const info = session.info && serverInfo ? { ...session.info, ...serverInfo } : session.info
  /* The collapsed sidebar's server tile (#53): its card's two lines, beside it. */
  /* Memoised: the bubble measures itself again whenever its text changes. */
  const serverDomain = info?.dnsServerDomain ?? ''
  const serverVersion = info?.version ?? '—'
  const serverTipText = useMemo(
    () => (
      <span className={styles.tipLines}>
        <span className={styles.tipName}>{serverDomain}</span>
        <span>DNS Server {serverVersion}</span>
      </span>
    ),
    [serverDomain, serverVersion],
  )
  const serverTip = useTooltip({
    text: serverTipText,
    placement: 'right',
    anchor: serverRef,
    describe: false,
  })

  // main.js: the document title carries the server domain and the version.
  const title = info ? `${info.dnsServerDomain} - Technitium DNS Server v${info.version}` : null
  useEffect(() => {
    if (title != null) document.title = title
  }, [title])

  const current = sections.find((s) => s.id === active) ?? sections[0]
  const navMarks = useAllNavMarks()
  /* Whether blocking is off or paused, marked on its entry (`BlockingMark.tsx`). */
  const blockingNow = useBlockingMark(session.token, permissions, sections.some((s) => s.id === 'blocking'))

  /*
  The jumps other screens' row menus make (`app/handoff.ts`). The section switch
  and the request land in the same render, so the target mounts already holding
  it; the effect below then forgets it, because the target has taken what it
  needs, and coming back later through the sidebar must not run it again: the
  screen comes back as it was left (`left-routes.ts`).

  A section the user cannot see is not opened: there would be no screen to land
  on.
  */
  const [pending, setPending] = useState<
    { dnsclient: DnsClientRequest } | { logs: QueryLogsRequest } | null
  >(null)
  useEffect(() => {
    if (pending != null) setPending(null)
  }, [pending])

  /*
  The command palette (deviation 26): Ctrl+K or ⌘K anywhere, or the field under the
  brand. The zones are read when it opens, at most once a minute, and only for a
  session that may see Zones.
  */
  const [palette, setPalette] = useState(false)
  const [paletteJump, setPaletteJump] = useState(0)
  /*
  The address a jump asked for. The screen that remounts reads it on its first
  render; the one it replaces may then take its own parameters out of the bar as it
  goes, some of them a microtask later (Zones drops `?zone=` that way, so the back
  button keeps the zone's own entry). A task after the remount, once all of that has
  run, the bar is set back to what was asked, replacing the entry.
  */
  const jumpUrl = useRef<string | null>(null)
  useEffect(() => {
    const asked = jumpUrl.current
    if (asked == null) return
    /* Cleared in the task, not here: StrictMode's rehearsal runs this twice and
       its cleanup cancels the first task. */
    const t = window.setTimeout(() => {
      jumpUrl.current = null
      if (window.location.pathname + window.location.search !== asked) {
        window.history.replaceState(null, '', asked)
      }
    }, 0)
    return () => window.clearTimeout(t)
  }, [paletteJump])
  const theme = useTheme()
  const zonesForPalette = useRef<{ at: number; items: PaletteItem[] } | null>(null)
  const [zoneItems, setZoneItems] = useState<PaletteItem[]>([])
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setPalette((v) => !v)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  useEffect(() => {
    if (!palette || !sections.some((x) => x.id === 'zones')) return
    const kept = zonesForPalette.current
    if (kept != null && Date.now() - kept.at < 60_000) {
      setZoneItems(kept.items)
      return
    }
    let alive = true
    void listAllZones(session.token).then((zones) => {
      if (!alive || zones == null) return
      const items = zones.map((z) => zoneItem(z.name, z.type))
      zonesForPalette.current = { at: Date.now(), items }
      setZoneItems(items)
    })
    return () => {
      alive = false
    }
  }, [palette, sections, session.token])

  const paletteItems = useCallback(
    (query: string): PaletteItem[] => {
      const visible = (id: string) => sections.some((x) => x.id === id)
      const pages = pageItems(
        sections.filter((x) => x.id !== 'profile'),
        (x) => (x.id === 'settings' ? MENU_TABS.slice() : visibleSubs(x, permissions)),
      )
      return [
        ...actionItems(query, visible),
        ...pages,
        ...zoneItems,
        ...accountItems({
          canChangePassword: session.type !== 'RemoteSSO' && session.type !== 'RemoteLDAP',
          canConfigure2fa: session.type !== 'RemoteSSO',
          sidebar: narrow ? null : rail ? 'expand' : 'collapse',
        }),
      ]
    },
    [sections, permissions, zoneItems, session.type, narrow, rail],
  )

  /* A recent entry was kept in this browser, maybe by another account: it is shown
     only where this session may go, as the entries built now are. */
  const paletteAllows = useCallback(
    (t: Target): boolean => {
      const visible = (id: string) => id === 'profile' || sections.some((x) => x.id === id)
      switch (t.kind) {
        case 'route':
          if (t.section === 'zones' && t.params?.zone != null) {
            return visible('zones') && zoneItems.some((z) => z.target.kind === 'route' && z.target.params?.zone === t.params?.zone)
          }
          if (!visible(t.section)) return false
          if (t.sub == null) return true
          {
            const sec = sections.find((x) => x.id === t.section)
            const subs = sec == null ? [] : t.section === 'settings' ? MENU_TABS.slice() : visibleSubs(sec, permissions)
            return subs.includes(t.sub) || (sec?.subs ?? []).includes(t.sub)
          }
        case 'dnsclient':
          return visible('dnsclient')
        case 'logs':
          return visible('logs')
        case 'modal':
          if (t.id === 'password') return session.type !== 'RemoteSSO' && session.type !== 'RemoteLDAP'
          if (t.id === 'twofa') return session.type !== 'RemoteSSO'
          return true
        /* A recent `Collapse sidebar` is not offered while it is already collapsed. */
        case 'sidebar':
          return !narrow && t.collapsed !== rail
        default:
          return true
      }
    },
    [sections, permissions, zoneItems, session.type, narrow, rail],
  )

  function runTarget(t: Target) {
    setDrawer(false)
    switch (t.kind) {
      case 'route': {
        rememberHere()
        const search = t.params != null ? `?${new URLSearchParams(t.params).toString()}` : ''
        /* A jump with parameters remounts the screen (`paletteJump`), so it is a way
           out wherever it goes (deviation 51). */
        const to = toTrail({ section: t.section, sub: t.sub }) + search
        guardedLeave(search !== '' ? null : to, () => jump(to, search, t))
        return
      }
      case 'dnsclient':
        handoff.queryDnsServer(t.domain, null, null)
        return
      case 'logs':
        handoff.showQueryLogs(t.domain, t.clientIp, null)
        return
      case 'modal':
        open(t.id)
        return
      case 'theme':
        theme.setChoice(t.choice)
        return
      case 'sidebar':
        setSidebar(t.collapsed)
        return
      case 'logout':
        guardedLeave(null, onLogout)
    }
  }

  /** A palette jump to a route, once nothing unsaved stands in the way. */
  function jump(to: string, search: string, t: Extract<Target, { kind: 'route' }>) {
    window.history.pushState(null, '', to)
    window.dispatchEvent(new PopStateEvent('popstate'))
    if (search === '') return
    /* `?check=` is spent by the screen that reads it (Blocking's check runs
       once and drops it), so it is not written back. */
    const kept = Object.fromEntries(Object.entries(t.params ?? {}).filter(([k]) => k !== 'check'))
    const keptSearch = Object.keys(kept).length > 0 ? `?${new URLSearchParams(kept).toString()}` : ''
    jumpUrl.current = keptSearch !== '' ? toTrail({ section: t.section, sub: t.sub }) + keptSearch : null
    setPaletteJump((n) => n + 1)
  }

  /*
  The sidebar's move: to a sub-section, with the search it was left with
  (`left-routes.ts`, for #46). The bar takes the address first, as a palette jump
  does, so the screen mounts on it: it reads its parameters from it, and what it
  held when it was left is matched against it. With a search, the bar is set back
  once the screen that goes has taken its own parameters out. Where the console
  already stands, nothing moves.
  */
  function goTo(section: string, target: string | null) {
    setDrawer(false)
    const here = activeRef.current
    if (here.section === section && here.sub === target) return
    rememberHere()
    const to = toTrail({ section, sub: target })
    const search = leftSearch(section, target == null ? null : toSlug(target))
    guardedLeave(to + search, () => {
      window.history.pushState(null, '', to + search)
      window.dispatchEvent(new PopStateEvent('popstate'))
      if (search === '') return
      jumpUrl.current = to + search
      setPaletteJump((n) => n + 1)
    })
  }

  /** The sub-section a section was left on, while it is still one this session sees. */
  function leftTarget(sec: Section): string | null {
    const slug = leftSub(sec.id)
    if (slug == null) return null
    const pool = sec.id === 'settings' ? MENU_TABS.slice() : visibleSubs(sec, permissions)
    return pool.find((t) => toSlug(t) === slug) ?? null
  }

  const handoff = useMemo<Handoff>(() => {
    const visible = (id: string) => sections.some((s) => s.id === id)
    return {
      queryDnsServer(domain, type, node) {
        if (!visible('dnsclient')) return
        rememberHere()
        guardedLeave(toTrail({ section: 'dnsclient', sub: null }), () => {
          setPending({ dnsclient: { domain, type: type ?? 'A', node: targetNode(node) } })
          setActive('dnsclient')
          setSub(null)
          setDrawer(false)
        })
      },
      showQueryLogs(domain, clientIp, node, filters) {
        if (!visible('logs')) return
        rememberHere()
        guardedLeave(toTrail({ section: 'logs', sub: 'Query Logs' }), () => {
          setPending({ logs: { domain, clientIp, node: targetNode(node), ...(filters != null ? { filters } : {}) } })
          setActive('logs')
          setSub('Query Logs')
          setDrawer(false)
        })
      },
      canShowQueryLogs: visible('logs'),
    }
  }, [sections])

  /*
  The effective sub. A section with sub-sections is ALWAYS in one of them, so
  `null` means "the first one".

  It is resolved here and not in each branch (there were five loose
  `sub ?? 'General'`, and the sidebar repeated the same workaround to decide what
  to mark) because a rule spread around is precisely the one that goes out of
  sync: the menu said "General" and the address bar said `/settings/`, which is
  half a page.

  A section with a detail page (`Section.detail`) is on its list while `sub` is null.
  */
  const currentSub =
    current?.subs != null ? (sub ?? current.subs[0] ?? null) : sub != null && current?.detail?.includes(sub) ? sub : null

  /* The page you are on is in view in the sidebar (2026-11-06). Its list scrolls
     inside the panel, and arriving straight on a section low in it (an
     Administration sub-page at 900 px of height) left the current entry below the
     fold. `nearest`, so an entry already in view does not move the list. */
  const navRef = useRef<HTMLElement>(null)
  useEffect(() => {
    navRef.current?.querySelector<HTMLElement>('[aria-current="page"]')?.scrollIntoView?.({ block: 'nearest' })
  }, [active, currentSub])

  /*
  The URL follows the state, and the state follows the URL. The guard is in
  `writeRoute`, which does not touch history if the route is already the current
  one: without it, responding to `popstate` by setting the state would write the
  route again.
  */
  // The first write normalises the URL and must leave no history entry.
  const firstRender = useRef(true)

  const activeRef = useRef({ section: current?.id ?? 'about', sub })
  useEffect(() => {
    if (current == null) return
    activeRef.current = { section: current.id, sub: currentSub }
    writeRoute({ section: current.id, sub: currentSub }, firstRender.current)
    firstRender.current = false
  }, [current, sub, currentSub])

  useEffect(() => {
    function onChanged() {
      translateLegacyRoute()
      const r = readRoute(sections)
      if (r == null) {
        // A route that does not resolve left the bar and the screen saying different
        // things. The screen rules: the URL is corrected.
        writeRoute({ section: activeRef.current.section, sub: activeRef.current.sub }, true)
        return
      }
      /*
      A half address (`/settings/`, with no sub) is completed here and not in the
      effect that writes the route: on going "back" the state does not change
      (`sub` was already `null`), so that effect does not run again and the bar was
      left saying half a page.

      And it is completed by replacing: pushing would leave a new entry pointing at
      where we already are, and the back button would go round in circles.
      */
      const section = sections.find((x) => x.id === r.section)
      const own = r.sub ?? section?.subs?.[0] ?? null
      if (own !== r.sub) writeRoute({ section: r.section, sub: own }, true)

      setActive((v) => (v === r.section ? v : r.section))
      setSub((v) => (v === own ? v : own))
    }
    window.addEventListener('popstate', onChanged)
    return () => window.removeEventListener('popstate', onChanged)
  }, [sections])

  return (
    <HandoffContext.Provider value={handoff}>
    <ThisServerName.Provider value={info?.dnsServerDomain ?? session.info?.dnsServerDomain ?? ''}>
    <SlotProvider>
      {(slot) => (
    <div className={styles.shell} data-rail={rail}>
      {drawer && (
        <button
          type="button"
          className={styles.veil}
          aria-label="Close menu"
          onClick={() => setDrawer(false)}
        />
      )}

      <aside ref={drawerRef} className={styles.side} data-open={drawer} inert={narrow && !drawer}>
        {/*
        What is running sits where each thing is named (2026-11-06): this console's
        version beside its name, the DNS server's under the account that is signed in
        to it. `Versions` runs the update checks once and hands back each mark.
        */}
        <Versions
          token={session.token}
          serverVersion={info?.version}
          domain={info?.dnsServerDomain}
          markHidden={markHidden}
          canCheckConsole={permissions?.DnsClient?.canView === true}
          compact={rail}
        >
          {({ serverMark, consoleMark }) => (
        <>
        <div className={styles.sbrand}>
          {/* Collapsed, the console's Update rides on the mark's corner (#53). */}
          <span className={styles.markAt}>
            <BrandMark size={30} />
            {rail && consoleMark && <span className={styles.pinAt}>{consoleMark}</span>}
          </span>
          <span className={styles.brandText}>
            <span className={styles.brandLine}>
              <span className={styles.brandName}>Technitium</span>
              <span className={styles.chipVer} title="Web Console version">
                <span className={text.sr}>Web Console </span>v{__CONSOLE_VERSION__}
              </span>
            </span>
            <span className={styles.brandLine}>
              <span className={styles.brandSub}>Console</span>
              {!rail && consoleMark}
            </span>
          </span>
        </div>
        {/*
        The sidebar's own edge, as a handle (#53, deviation 61): it sits on the border
        it moves, level with the brand, and travels with it, so it is in the same place
        relative to the sidebar open or collapsed. Never on a narrow screen, where the
        sidebar is a drawer and the top bar's Menu already opens and closes it.
        */}
        {!narrow && (
          <button
            ref={edgeRef}
            type="button"
            className={styles.edge}
            aria-label={edgeLabel}
            onClick={() => {
              setEdgeQuiet(true)
              setSidebar(!rail)
            }}
            onMouseEnter={edgeTip.events.onMouseEnter}
            onFocus={edgeTip.events.onFocus}
            onMouseLeave={() => {
              /* A click leaves the focus on it: the label waits for the focus to go too. */
              if (document.activeElement !== edgeRef.current) setEdgeQuiet(false)
              edgeTip.events.onMouseLeave()
            }}
            onBlur={() => {
              setEdgeQuiet(false)
              edgeTip.events.onBlur()
            }}
          >
            <Icon name={rail ? 'chevronRight' : 'chevronLeft'} size={13} />
            {edgeTip.bubble}
          </button>
        )}
        {/* The palette's door: a field that is a button, with its shortcut. */}
        <button
          ref={findRef}
          type="button"
          className={styles.find}
          onClick={() => setPalette(true)}
          aria-keyshortcuts="Control+K Meta+K"
          {...(rail ? findTip.events : {})}
        >
          <Icon name="search" size={16} />
          <span className={styles.findText}>Search or jump to…</span>
          <kbd className={styles.findKeys}>{PALETTE_KEYS}</kbd>
          {rail && findTip.bubble}
        </button>
        <nav ref={navRef} className={styles.slist} role="navigation" aria-label="Sections">
          {/*
          This is a navigation menu, and until now it claimed to be a `tablist`.

          It was declared as tabs when the console had no addresses: twelve
          `role="tab"` over a single panel. Once it gained real routes
          (`app/route.ts`) the description stopped being true (the ARIA guidance is
          explicit: if activating the element leads to another URL, it is a link,
          not a tab), and on top of that the sub-sections hung INSIDE the `tablist`
          as loose buttons, which is a child that role does not allow. It announced
          "tab 3 of 12" and navigated.

          Now they are links with real `href`s: they open in a new tab, they are
          copied and bookmarked. The plain click is intercepted by the application
          (there is no reload); the modifier click is passed through to the
          browser, which is what the routes existing as files is for. The active
          section is marked with `data-active` (that is visual state) and
          `aria-current="page"` is reserved for ONE thing: the page you are on,
          which is the sub-section when there is one.
          */}
          {NAV.map((group, g) => {
            const entries = group.entries.filter((e) => sections.some((sec) => sec.id === e.section))
            if (entries.length === 0) return null
            const headingId = group.heading != null ? `nav-${toSlug(group.heading)}` : undefined
            return (
              <div className={styles.group} key={g} role={headingId != null ? 'group' : undefined} aria-labelledby={headingId}>
                {group.heading != null && (
                  <span className={styles.heading} id={headingId}>{group.heading}</span>
                )}
                {entries.map((entry) => {
                  const sec = sections.find((x) => x.id === entry.section)!
                  const subs = UNFOLDS.has(sec.id) ? visibleSubs(sec, permissions) : []
                  /* Where the section was left, or its first sub-section (#46). */
                  const target = entry.sub ?? leftTarget(sec) ?? subs[0] ?? sec.subs?.[0] ?? null
                  const here = sec.id === current?.id
                  const active = here && (entry.sub == null || entry.sub === currentSub)
                  /* Collapsed, the sub-sections live in the entry's panel, so the entry
                     itself is where you are (#53). */
                  const open = here && subs.length > 0 && !rail
                  const label = entry.sub ?? sec.label
                  const subLinks = subs.map((t) => (
                    <a
                      key={t}
                      className={styles.s2}
                      href={toTrail({ section: sec.id, sub: t })}
                      aria-current={here && t === currentSub ? 'page' : undefined}
                      onClick={(e) => {
                        if (!plainClick(e)) return
                        e.preventDefault()
                        goTo(sec.id, t)
                      }}
                    >
                      {t}
                      {navMarks[sec.id]?.[t] != null && (
                        <>
                          <span className={text.sr}>, {navMarks[sec.id]?.[t]}</span>
                          <span className={styles.subMark} aria-hidden="true" />
                        </>
                      )}
                    </a>
                  ))
                  /* A sub-section's mark (Lists' unsaved changes) shows on the icon
                     while the sub-sections are out of sight. */
                  const marked = rail && Object.values(navMarks[sec.id] ?? {}).some((m) => m != null)
                  const blockingDot = sec.id === 'blocking' && rail && blockingNow != null
                  return (
                    <RailEntry
                      key={`${sec.id}/${entry.sub ?? ''}`}
                      on={rail}
                      label={
                        <>
                          {label}
                          {sec.id === 'blocking' && <BlockingMark mark={blockingNow} />}
                        </>
                      }
                      panel={subs.length > 0 ? subLinks : undefined}
                    >
                      <a
                        className={styles.s}
                        href={toTrail({ section: sec.id, sub: target })}
                        data-active={active || (rail && here && subs.length > 0)}
                        data-open={subs.length > 0 ? open : undefined}
                        /* Collapsed, the page is the sub-section in the panel; the
                           entry says it holds it, as `true` and not `page`, so there is
                           still one page however the panel stands. */
                        aria-current={
                          rail && here && subs.length > 0 ? 'true' : active && !open ? 'page' : undefined
                        }
                        title={sec.id === 'blocking' && !rail ? blockingNow?.label : undefined}
                        onClick={(e) => {
                          if (!plainClick(e)) return
                          e.preventDefault()
                          /* Closed first (in `goTo`), so Cancel on an unsaved form shows that form. */
                          goTo(sec.id, target)
                        }}
                      >
                        <span className={styles.ico}>
                          <Icon name={(entry.sub != null ? SUB_ICONS[entry.sub] : undefined) ?? ICONS[sec.id] ?? 'about'} size={16} />
                          {(marked || blockingDot) && (
                            <span className={styles.icoMark}>
                              {blockingDot ? <BlockingMark mark={blockingNow} dot /> : <span className={styles.subMark} aria-hidden="true" />}
                            </span>
                          )}
                        </span>
                        <span className={styles.label}>{label}</span>
                        {sec.id === 'blocking' && (rail ? <BlockingWords mark={blockingNow} /> : <BlockingMark mark={blockingNow} />)}
                      </a>
                      {open && <div className={styles.sub}>{subLinks}</div>}
                    </RailEntry>
                  )
                })}
              </div>
            )
          })}
        </nav>

        {/* The server and the account, at the foot. When narrow you reach it via the drawer. */}
        <div className={styles.footSide}>
          {/*
          Upstream's footer links, recovered.

          Upstream has them in a `div#footer` hanging off the `body`, so they are
          visible on ALL its screens, the login one included: Technitium, Blog,
          Donate, DNS Client and GitHub. There were none here, and two of them
          (technitium.com and dnsclient.net) appeared nowhere else in the console:
          they had been lost entirely.

          "About" is not repeated because in this redesign it is a sidebar section,
          right above.
          */}
          {/*
          What is running, and whether there is anything newer. The server's
          domain heads it because the block is about that server, which is the
          pairing upstream makes in its panel title.
          */}
          {/* The server the account is signed in to, and the version it runs.
              Collapsed (#53), a tile with the same two lines, read aloud and shown
              beside it on hover, its Update on the corner. */}
          {rail ? (
            <div ref={serverRef} className={styles.serverRail} {...serverTip.events}>
              <Icon name="server" size={16} aria-hidden="true" />
              <span className={text.sr}>{info?.dnsServerDomain ?? ''}, DNS Server {info?.version ?? '—'}</span>
              {serverMark && <span className={styles.pinAt}>{serverMark}</span>}
              {serverTip.bubble}
            </div>
          ) : (
          <div className={styles.server}>
            <span className={styles.serverName} title={info?.dnsServerDomain}>{info?.dnsServerDomain ?? ''}</span>
            <span className={styles.serverLine}>
              <span className={styles.serverVer}>
                DNS Server <b>{info?.version ?? '—'}</b>
              </span>
              {serverMark}
            </span>
          </div>
          )}
          {/* The account menu in four groups (2026-11-06), each entry with its
              icon, as the long row menus have: the profile; the account's
              credentials; how the console looks and notifies; and Logout on its
              own, in red. Same entries, same words and same order as upstream's
              (index.html:66-74); only the lines between them and the icons are
              ours. */}
          <Menu label={displayName} text={displayName} anchor="left" asRow rail={rail}>
            {(close) => (
              <>
                {/* A page since 2026-11-06 (deviation 21): it navigates to
                    `/profile/`, where upstream opens `modalMyProfile`. */}
                <MenuItem
                  icon="user"
                  onClick={() => {
                    close()
                    setDrawer(false)
                    guardedLeave(toTrail({ section: 'profile', sub: null }), () => {
                      setActive('profile')
                      setSub(null)
                    })
                  }}
                >
                  My Profile
                </MenuItem>
                <Separator />
                {/* main.js:71-87 (v15.5.1) switches on `sessionData.type`:
                    `RemoteSSO` hides both, `RemoteLDAP` hides only the password
                    (the directory owns it, the 2FA is still this server's) and
                    `Local` or anything else shows both. */}
                {session.type !== 'RemoteSSO' && session.type !== 'RemoteLDAP' && (
                  <MenuItem icon="lock" onClick={() => { close(); open('password') }}>
                    Change Password
                  </MenuItem>
                )}
                {session.type !== 'RemoteSSO' && (
                  <MenuItem icon="shield" onClick={() => { close(); open('twofa') }}>
                    Configure 2FA
                  </MenuItem>
                )}
                <MenuItem icon="key" onClick={() => { close(); open('token') }}>
                  Create API Token
                </MenuItem>
                <Separator />
                {/* index.html:71: after the account's own entries, before the
                    update notification. */}
                <MenuItem icon="theme" onClick={() => { close(); open('theme') }}>
                  Change Theme
                </MenuItem>
                {/*
                One entry and not two: upstream declares both and hides one
                (`index.html:72-73`, `initUpdateNotificationMenu`), which is how
                you write a toggle in jQuery. The literal of each is upstream's.
                */}
                {silenced ? (
                  <MenuItem icon="bellOff" onClick={() => { close(); unsilence() }}>
                    Enable Update Notification
                  </MenuItem>
                ) : (
                  <MenuItem icon="bell" onClick={() => { close(); setAskSilence(true) }}>
                    Disable Update Notification
                  </MenuItem>
                )}
                <MenuItem icon="clock" onClick={() => { close(); open('timezone') }}>
                  Display Timezone
                </MenuItem>
                <Separator />
                <MenuItem icon="logout" tone="danger" onClick={() => { close(); guardedLeave(null, onLogout) }}>
                  Logout
                </MenuItem>
              </>
            )}
          </Menu>
        </div>
        </>
          )}
        </Versions>
      </aside>

      <div className={styles.main}>
        {/*
        On a WIDE screen there is no header: it only carried the server domain and
        the account menu, both pinned to the right edge, and it measured 1224×52
        with 78 % of the width empty (952 px out of 1224), pushing every section's
        title down to `y=76`. Both things move down to the foot of the sidebar,
        which had 377 px free, 42 % of its height.

        On a NARROW screen it is needed, because the sidebar is a closed drawer and
        its trigger has to live outside.
        */}
        <header className={styles.rtop}>
          <button
            ref={menuButtonRef}
            type="button"
            className={styles.hamburger}
            aria-label="Menu"
            aria-expanded={drawer}
            onClick={() => setDrawer((v) => !v)}
          >
            <Icon name="menu" size={18} />
          </button>
          <button type="button" className={styles.findIcon} aria-label="Search" onClick={() => setPalette(true)}>
            <Icon name="search" size={17} />
          </button>
          <span className={styles.topBrand}>
            <BrandMark size={26} />
            <span className={styles.brandText}>
              <span className={styles.brandName}>Technitium</span>
              <span className={styles.brandSub}>Console</span>
            </span>
          </span>
        </header>

        {/* Neither `tabpanel` nor `aria-labelledby`: ever since each section has its
            own URL this is not a panel being switched, it is the page. */}
        <main className={styles.body} id="panel-section">
        {/*
      The chrome slot: the chrome provides the PLACE, the screen provides the
      control. See `ChromeSlot.tsx`: the node selector belongs to each screen,
      with its memory and its options, and none of them hears about the others.

      It stays empty while nobody uses it, and then it takes up nothing: it is a
      `div` with no content.
        */}
        <div ref={slot} className={styles.chromeSlot} />
        {/* The chrome's own alert slot. Upstream's `showAlert` with no
            destination is a page-level alert, and until now the chrome had
            nowhere to put one. */}
        <Notifier notice={chromeNotice} onClose={() => setChromeNotice(null)} />
        {/* Keyed on the palette's jumps, so a screen it opens on a name reads the
            address bar again even when it was already on screen. */}
        <Fragment key={paletteJump}>
        {current?.id === 'dashboard' ? (
          <Dashboard
            token={session.token}
            nodes={session.info?.clusterNodes ?? []}
            clusterInitialised={session.info?.clusterInitialized === true}
            canViewLogs={permissions?.Logs?.canView !== false}
            serverDomain={info?.dnsServerDomain}
            permissions={permissions}
          />
        ) : current?.id === 'clients' ? (
          <Clients
            token={session.token}
            permissions={permissions}
            nodes={session.info?.clusterNodes ?? []}
            clusterInitialised={session.info?.clusterInitialized === true}
            serverDomain={info?.dnsServerDomain}
          />
        ) : current?.id === 'dnsclient' ? (
          <DnsClient
            token={session.token}
            nodes={session.info?.clusterNodes ?? []}
            clusterInitialised={session.info?.clusterInitialized === true}
            request={pending != null && 'dnsclient' in pending ? pending.dnsclient : undefined}
          />
        ) : current?.id === 'profile' ? (
          <Profile
            token={session.token}
            nodes={session.info?.clusterNodes ?? []}
            clusterInitialised={session.info?.clusterInitialized === true}
            revision={accountRevision}
            onProfile={(p) => {
              setDisplayName(p.displayName)
              setTotpEnabled(p.totpEnabled)
            }}
            onOpen={open}
          />
        ) : current?.id === 'about' ? (
          <About info={info} />
        ) : current?.id === 'apps' && currentSub === ADVANCED_BLOCKING_DETAIL ? (
          <AdvancedBlocking
            token={session.token}
            nodes={session.info?.clusterNodes ?? []}
            clusterInitialised={session.info?.clusterInitialized === true}
            canReadLogs={permissions?.Logs?.canView !== false}
          />
        ) : current?.id === 'apps' ? (
          <Apps
            token={session.token}
            nodes={session.info?.clusterNodes ?? []}
            clusterInitialised={session.info?.clusterInitialized === true}
          />
        ) : current?.id === 'cache' ? (
          <Cache token={session.token} nodes={session.info?.clusterNodes ?? []} clusterInitialised={session.info?.clusterInitialized === true} />
        ) : current?.id === 'blocking' && currentSub === 'Settings' && permissions?.Settings?.canView !== false ? (
          /* Blocking's Settings page: the Settings form with its Blocking pane alone
             (deviation 24). Same permissions as Settings' own Save. */
          <Settings
            only={{ pane: 'Blocking', section: 'Blocking', title: 'Settings' }}
            token={session.token}
            nodes={session.info?.clusterNodes ?? []}
            clusterInitialised={session.info?.clusterInitialized === true}
            canModify={permissions?.Settings?.canModify !== false}
            canFlushCache={permissions?.Cache?.canDelete !== false}
            canBackup={permissions?.Settings?.canDelete !== false}
            serverDomain={session.info?.dnsServerDomain}
            onServerInfo={setServerInfo}
            onRecordSettings={setRecordSettings}
          />
        ) : current?.id === 'blocking' ? (
          <Blocking
            token={session.token}
            sub={currentSub}
            onSubChange={setSub}
            permissions={permissions}
            nodes={session.info?.clusterNodes ?? []}
            clusterInitialised={session.info?.clusterInitialized === true}
            serverDomain={info?.dnsServerDomain}
          />
        ) : current?.id === 'zones' ? (
          <Zones
            token={session.token}
            nodes={session.info?.clusterNodes ?? []}
            clusterInitialised={session.info?.clusterInitialized === true}
            canModify={permissions?.Zones?.canModify !== false}
            canDelete={permissions?.Zones?.canDelete !== false}
            clusterDomain={session.info?.clusterDomain}
            useSoaSerialDateScheme={(recordSettings ?? session.info)?.useSoaSerialDateScheme === true}
            dnssecValidation={(recordSettings ?? session.info)?.dnssecValidation !== false}
            recordTtls={{
              defaultRecordTtl: (recordSettings ?? session.info)?.defaultRecordTtl ?? 3600,
              defaultNsRecordTtl: (recordSettings ?? session.info)?.defaultNsRecordTtl ?? 14400,
              defaultSoaRecordTtl: (recordSettings ?? session.info)?.defaultSoaRecordTtl ?? 900,
            }}
          />
        ) : current?.id === 'dhcp' ? (
          <Dhcp
            token={session.token}
            nodes={session.info?.clusterNodes ?? []}
            clusterInitialised={session.info?.clusterInitialized === true}
            sub={currentSub ?? 'Leases'}
            onSubChange={setSub}
            canModify={permissions?.DhcpServer?.canModify !== false}
            canDelete={permissions?.DhcpServer?.canDelete !== false}
          />
        ) : current?.id === 'logs' ? (
          /* "Delete All Stats" lives on the Logs screen but asks for the
             Dashboard's permission (WebServiceLogsApi.cs:135). Not an oversight. */
          <Logs
            token={session.token}
            nodes={session.info?.clusterNodes ?? []}
            clusterInitialised={session.info?.clusterInitialized === true}
            sub={currentSub ?? 'View Logs'}
            onSubChange={setSub}
            canDeleteLogs={permissions?.Logs?.canDelete !== false}
            canDeleteStats={permissions?.Dashboard?.canDelete !== false}
            request={pending != null && 'logs' in pending ? pending.logs : undefined}
          />
        ) : current?.id === 'admin' ? (
          /* No permission props on purpose: upstream hides and disables nothing
             inside Administration, only the whole section (main.js:165). The one
             exception is OURS: Cluster's Settings Across Nodes card reads
             `settings/get`, which needs Settings: View (deviation 31). */
          <Admin
            token={session.token}
            sub={currentSub ?? 'Sessions'}
            onSubChange={setSub}
            canViewSettings={permissions?.Settings?.canView !== false}
            canViewDashboard={permissions?.Dashboard?.canView !== false}
          />
        ) : current?.id === 'settings' ? (
          /* main.js:906-930: three different permissions in a single bar:
             saving requires Settings.canModify, flushing the cache
             Cache.canDelete, and backup/restore Settings.canDelete. */
          <Settings
            token={session.token}
            nodes={session.info?.clusterNodes ?? []}
            clusterInitialised={session.info?.clusterInitialized === true}
            sub={currentSub ?? 'General'}
            onSubChange={setSub}
            canModify={permissions?.Settings?.canModify !== false}
            canFlushCache={permissions?.Cache?.canDelete !== false}
            canBackup={permissions?.Settings?.canDelete !== false}
            serverDomain={session.info?.dnsServerDomain}
            onServerInfo={setServerInfo}
            onRecordSettings={setRecordSettings}
          />
        ) : null}
        </Fragment>
        </main>

        {/*
        Upstream's links, at the foot of the page and not in the side panel.

        Upstream hangs them off a `div#footer` on the `body`, below everything:
        they are destinations you go to when you have finished, not navigation you
        use while working. In the side panel they sat between the sections and the
        account, competing with both; here they close the page, which is where
        they were.
        */}
        <footer className={styles.footMain}>
          <FooterLinks />
        </footer>
      </div>

      <ChangePassword
        open={modal === 'password'}
        onOpenChange={(o) => {
          setModal(o ? 'password' : null)
          if (!o) setForcedCurrentPassword(undefined)
        }}
        totpEnabled={totpEnabled}
        token={session.token}
        username={session.username}
        currentPassword={forcedCurrentPassword}
        onNotice={setChromeNotice}
      />
      <Configure2FA
        open={modal === 'twofa'}
        onOpenChange={(o) => setModal(o ? 'twofa' : null)}
        token={session.token}
        username={session.username}
        onChanged={(enabled) => {
          setTotpEnabled(enabled)
          setAccountRevision((n) => n + 1)
        }}
        onNotice={setChromeNotice}
      />
      <CreateApiToken
        open={modal === 'token'}
        onOpenChange={(o) => setModal(o ? 'token' : null)}
        username={session.username}
        token={session.token}
        onCreated={() => setAccountRevision((n) => n + 1)}
      />
      <LeaveConfirm />
      <CommandPalette open={palette} onOpenChange={setPalette} items={paletteItems} allowed={paletteAllows} onRun={(item) => runTarget(item.target)} />
      <ChangeTheme
        open={modal === 'theme'}
        onOpenChange={(o) => setModal(o ? 'theme' : null)}
      />
      <ChangeTimezone
        open={modal === 'timezone'}
        onOpenChange={(o) => setModal(o ? 'timezone' : null)}
      />

      {/* Upstream asks with a native `confirm()`; this console asks with its own,
          and the sentence is upstream's, whole. */}
      <Confirm
        open={askSilence}
        title="Disable Update Notification"
        text={
          'Disabling update notification will prevent the Web Console from showing new update notification when you login. You will have to manually find out if a new update is available.\n\nAre you sure you want to disable update notification?'
        }
        label="Disable"
        onClose={() => setAskSilence(false)}
        onConfirm={silence}
      />
    </div>
      )}
    </SlotProvider>
    </ThisServerName.Provider>
    </HandoffContext.Provider>
  )
}
