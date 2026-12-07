import type { ReactNode } from 'react'
import { useCallback, useEffect, useId, useRef, useState, type CSSProperties } from 'react'
import { Button } from '../../ui/Button'
import { Dialog } from '../../ui/Dialog'
import { Field, Input, Select } from '../../ui/Field'
import { SectionHeader } from '../../ui/SectionHeader'
import { Loading } from '../../ui/Empty'
import { Warning } from '../../ui/PanelForm'
import { DataFoot, DataTable, End, Grow } from '../../ui/DataTable'
import { TOKEN_PRIVILEGES, TOKEN_SHOWN_ONCE } from '../modals/CreateApiToken'
import {
  createApiToken,
  deleteAdminSession,
  listSessions,
  listUsers,
  type AdminSession,
  type CreatedApiToken,
} from '../../api/admin'
import { primaryNodeName, type ClusterState } from '../../api/admin-cluster'
import { UserDetails } from './UserDetails'
import { fromNow, dateTime } from './dates'
import {
  noticeFromFailure,
  Confirm,
  MRow,
  NodePicker,
  type Notice,
} from './parts'
import tbl from '../../ui/Table.module.css'
import { ExpandAll, useDetails } from '../../ui/ExpandAll'
import { RowAction, Th, useSort, type Keys, Table } from '../../ui/Table'
import { Menu } from '../../ui/Menu'
import { Notifier } from '../../ui/Notifier'
import { sessionKind } from '../profile/profile'
import { SessionsSummary } from './SessionsSummary'
import { useBarParam } from './bar-param'
import { Applied } from './ListParts'
import lists from './AdminLists.module.css'
import { DialogForm, DialogPair, dialogForm as df } from '../../ui/DialogForm'

/*
`refreshAdminSessions`, `showCreateApiTokenModal`, `createApiToken` and
`deleteAdminSession` (auth.js:856-1082).

Three things you do not see by looking at the table:

  · The "Create Token" button hides when this server is NOT the cluster's primary
    node (auth.js:915-918), because the endpoint only runs there
    (DnsWebService.cs:2298). The check is against the `server` of the response's
    envelope, not against the session's domain.
  · When deleting, the `node` that travels depends on the session's TYPE: the
    primary node if it is an API token, the node chosen in the dropdown in any
    other case (auth.js:1050-1055).
  · The delete's success alert comes out on the PAGE; the create-token modal's,
    inside the modal. Upstream picks the place on each call.

The layout is deviation 23: three cells over ONE data table; its toolbar holds the
search and, at its end, the node picker and `Create Token`, where upstream floats
them over the table. One session per line (type, token name, partial token and
`(current)`; the date and how long ago; the address; the user agent cut to the
line), the user agent whole under `Details`, and upstream's `⋮` menu (View User
Details, Delete Session). The search and the type pressed in the strip narrow what
is drawn and ask nothing; they travel in the bar (`?q=`, `?type=`).
*/

interface Props {
  /** The section sub-navigation, drawn under the header. */
  tabs?: ReactNode
  token: string | null
  cluster: ClusterState | null
  /** Controlled by Admin so Sessions and Cluster keep the same chosen node. */
  node?: string
  onNodeChange?: (node: string) => void
  onNotice: (a: Notice) => void
}

/* `sortTable('tbodyAdminSessions', 0..4)`. The "Session" cell is read as it is
   drawn: the token's name if it has one, the partial token and its type. */
const KEYS: Keys<AdminSession> = {
  username: (s) => s.username,
  session: (s) =>
    [s.tokenName ?? '', `[${s.partialToken}]`, s.isCurrentSession ? '(current)' : '', s.type]
      .filter(Boolean)
      .join(' '),
  lastSeen: (s) => dateTime(s.lastSeen),
  address: (s) => s.lastSeenRemoteAddress,
  agent: (s) => s.lastSeenUserAgent,
}

function matches(s: AdminSession, needle: string): boolean {
  if (needle === '') return true
  return [s.username, s.tokenName ?? '', s.partialToken, s.lastSeenRemoteAddress, s.lastSeenUserAgent].some((v) =>
    v.toLowerCase().includes(needle),
  )
}

export function Sessions({ tabs, token, cluster, node: controlledNode, onNodeChange, onNotice }: Props) {
  const [localNode, setLocalNode] = useState('')
  const node = controlledNode ?? localNode
  const setNode = onNodeChange ?? setLocalNode
  const [sessions, setSessions] = useState<AdminSession[]>([])
  const [server, setServer] = useState('')
  const [loading, setLoading] = useState(true)
  const [pendingDelete, setPendingDelete] = useState<AdminSession | null>(null)
  const [create, setCreate] = useState(false)
  const [viewUser, setViewUser] = useState<string | null>(null)
  const [search, setSearch] = useBarParam('q')
  const [kind, setKind] = useBarParam('type')

  /* Only the latest read's answer is applied: the node can change with a read in
     flight, and a node's sessions must not land under another (as `blocking/Rules.tsx`). */
  const asked = useRef(0)
  const load = useCallback(async () => {
    const mine = ++asked.current
    setLoading(true)
    const outcome = await listSessions(token, node)
    if (mine !== asked.current) return
    setLoading(false)

    if (outcome.kind !== 'ok') {
      setSessions([])
      onNotice(noticeFromFailure(outcome))
      return
    }
    setSessions(outcome.data.response.sessions)
    setServer(outcome.data.server)
  }, [token, node, onNotice])

  useEffect(() => {
    void load()
  }, [load])

  const needle = search.trim().toLowerCase()
  const shown = sessions.filter((s) => (kind === '' || sessionKind(s.type).key === kind) && matches(s, needle))
  const { rows: visibleSessions, sort, toggle } = useSort(KEYS, shown)

  const primary = primaryNodeName(cluster)
  const canCreateToken = primary === '' || primary === server

  async function remove(s: AdminSession) {
    setPendingDelete(null)
    const target = s.type === 'ApiToken' ? primary : node
    const outcome = await deleteAdminSession(token, s.partialToken, target)

    if (outcome.kind !== 'ok') {
      onNotice(noticeFromFailure(outcome))
      return
    }
    setSessions((list) => list.filter((x) => x.partialToken !== s.partialToken))
    onNotice({
      type: 'success',
      title: 'Session Deleted!',
      text: 'The user session was deleted successfully.',
    })
  }

  const kindApplied = kind === '' ? null : sessionKind(kind)

  return (
    <>
      <SectionHeader
        section="Administration"
        title="Sessions"
        tabs={tabs}
        titleAction={<RowAction icon="refresh" name="Refresh" disabled={loading} onClick={() => void load()} />}
      />

      {loading ? (
        <Loading />
      ) : (
        <>
          <SessionsSummary sessions={sessions} kind={kind} search={search} onKind={setKind} onSearch={setSearch} />
          <DataTable
            toolbar={
              <>
                <Grow>
                  <Field inline label="Search">
                    {(id) => (
                      <Input
                        id={id}
                        search
                        placeholder="Username, token, address or user agent"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                      />
                    )}
                  </Field>
                </Grow>
                <End>
                  {kindApplied != null && (
                    <Applied label={kindApplied.name} colour={kindApplied.colour} onClear={() => setKind('')} />
                  )}
                  <NodePicker cluster={cluster} value={node} onChange={setNode} label="Cluster Node" />
                  {canCreateToken && (
                    <Button lead="key" variant="primary" onClick={() => setCreate(true)}>
                      Create Token
                    </Button>
                  )}
                </End>
              </>
            }
            foot={
              <DataFoot
                count={
                  shown.length === sessions.length
                    ? `Total Sessions: ${sessions.length}`
                    : `Total Sessions: ${sessions.length}, ${shown.length} shown`
                }
              />
            }
          >
            <Table
              stack
              header={
                <>
                  <Th field="username" sort={sort} onSort={toggle}>Username</Th>
                  <Th field="session" sort={sort} onSort={toggle}>Session</Th>
                  <Th field="lastSeen" sort={sort} onSort={toggle}>Last Seen</Th>
                  <Th field="address" sort={sort} onSort={toggle}>Remote Address</Th>
                  <Th field="agent" sort={sort} onSort={toggle}>User Agent</Th>
                  <th className={tbl.actionsCell}><ExpandAll after={1} /></th>
                </>
              }
              isEmpty={visibleSessions.length === 0}
              emptyText="No Session Found"
              columns={6}
            >
              {visibleSessions.map((s) => (
                <SessionLine
                  key={s.partialToken}
                  s={s}
                  onUser={() => setViewUser(s.username)}
                  onDelete={() => setPendingDelete(s)}
                />
              ))}
            </Table>
          </DataTable>
        </>
      )}

      <Confirm
        open={pendingDelete !== null}
        title="Delete Session"
        text={`Are you sure you want to delete the session [${pendingDelete?.partialToken ?? ''}] ?`}
        label="Delete"
        onClose={() => setPendingDelete(null)}
        onConfirm={() => pendingDelete && void remove(pendingDelete)}
      />

      <CreateApiToken
        open={create}
        token={token}
        onClose={() => setCreate(false)}
        onCreated={() => void load()}
      />

      {/* It is mounted only when needed so its load starts from scratch every
          time it opens, just as in upstream. On saving from here upstream does NOT
          redraw any row: it reloads the sessions list (auth.js:1467). */}
      {viewUser != null && (
        <UserDetails
          open
          username={viewUser}
          token={token}
          cluster={cluster}
          onClose={() => setViewUser(null)}
          onSaved={() => void load()}
          onNotice={onNotice}
        />
      )}
    </>
  )
}

/*
One session, one line. My own session's row is washed in `--acc-bg` and still says
`(current)`: the colour finds the row, the word says which it is (as this node's
row in Cluster). The type is upstream's label in its series colour.
*/
function SessionLine({ s, onUser, onDelete }: { s: AdminSession; onUser: () => void; onDelete: () => void }) {
  const [open, setOpen] = useDetails()
  const detail = useId()
  const k = sessionKind(s.type)
  return (
    <>
      <tr className={[s.isCurrentSession ? tbl.rowSelf : '', open ? lists.openRow : ''].filter(Boolean).join(' ') || undefined}>
        <td className={tbl.lead}>
          <button type="button" className={lists.link} onClick={onUser}>
            {s.username}
          </button>
        </td>
        <td className={tbl.lead}>
          <span className={lists.session}>
            <span className={lists.kind} style={{ '--sw': k.colour } as CSSProperties}>{k.name}</span>
            {s.tokenName != null && <span className={lists.tokenName}>{s.tokenName}</span>}
            <span className={lists.partial}>{`[${s.partialToken}]`}</span>
            {s.isCurrentSession && <span className={lists.current}>(current)</span>}
          </span>
        </td>
        <td className={lists.nowrap}>
          <span className={lists.mono}>{dateTime(s.lastSeen)}</span>
          <span className={lists.age}>{`(${fromNow(s.lastSeen)})`}</span>
        </td>
        <td className={lists.mono}>{s.lastSeenRemoteAddress}</td>
        <td className={lists.clipCell}>
          <span className={lists.clip} title={s.lastSeenUserAgent}>{s.lastSeenUserAgent}</span>
        </td>
        <td className={tbl.actionsCell}>
          <div className={tbl.actions}>
            <RowAction
              icon={open ? 'chevronDown' : 'chevronRight'}
              name="Details"
              aria-expanded={open}
              aria-controls={detail}
              onClick={() => setOpen((v) => !v)}
            />
            <Menu label={`Actions for ${s.partialToken}`}>
              {(close) => (
                <>
                  <button type="button" onClick={() => { close(); onUser() }}>
                    View User Details
                  </button>
                  <button type="button" data-variant="danger" onClick={() => { close(); onDelete() }}>
                    Delete Session
                  </button>
                </>
              )}
            </Menu>
          </div>
        </td>
      </tr>
      {open && (
        <tr id={detail} className={lists.detailRow}>
          <td colSpan={6} className={lists.detailCell}>
            <dl className={lists.detail}>
              <div>
                <dt>Type</dt>
                <dd>{k.name}</dd>
              </div>
              <div className={lists.wide}>
                <dt>User Agent</dt>
                <dd className={lists.whole}>{s.lastSeenUserAgent}</dd>
              </div>
            </dl>
          </td>
        </tr>
      )}
    </>
  )
}

/*
`showCreateApiTokenModal` (auth.js:936). It is the administrative sibling of the
user menu's "Create API Token" modal: here the username is CHOSEN from a dropdown
loaded with `admin/users/list`, and the endpoint is
`admin/sessions/createToken`, not `user/createToken`.
*/
function CreateApiToken({
  open,
  token,
  onClose,
  onCreated,
}: {
  open: boolean
  token: string | null
  onClose: () => void
  onCreated: () => void
}) {
  const [users, setUsers] = useState<string[]>([])
  const [loading, setLoading] = useState(true)
  const [user, setUser] = useState('')
  const [name, setName] = useState('')
  const [created, setCreated] = useState<CreatedApiToken | null>(null)
  const [notice, setNotice] = useState<Notice | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!open) return
    let live = true
    setLoading(true)
    setNotice(null)
    setCreated(null)
    setName('')
    void listUsers(token).then((outcome) => {
      if (!live) return
      setLoading(false)
      if (outcome.kind !== 'ok') {
        setNotice(noticeFromFailure(outcome))
        return
      }
      const names = outcome.data.response.users.map((u) => u.username)
      setUsers(names)
      setUser(names[0] ?? '')
    })
    return () => {
      live = false
    }
  }, [open, token])

  async function create() {
    if (user === '') {
      setNotice({ type: 'warning', title: 'Missing!', text: 'Please select a username.' })
      return
    }
    if (name === '') {
      setNotice({ type: 'warning', title: 'Missing!', text: 'Please enter a token name.' })
      return
    }

    setBusy(true)
    const outcome = await createApiToken(token, user, name)
    setBusy(false)

    if (outcome.kind !== 'ok') {
      setNotice(noticeFromFailure(outcome))
      return
    }

    setCreated(outcome.data.response)
    setNotice({
      type: 'success',
      title: 'Token Created!',
      text: 'API token was created successfully.',
    })
    onCreated()
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => !o && onClose()}
      /* 720, as the user menu's own Create API Token: the same dialog from two
         entrances, and the token it shows is a long line. */
      size="medium"
      title="Create API Token"
      actions={
        <>
          {created == null && (
            <Button type="submit" variant="primary" disabled={busy || loading} onClick={() => void create()}>
              Create
            </Button>
          )}
        </>
      }
    >
      <Notifier notice={notice} onClose={() => setNotice(null)} />

      {/* The privileges `Warning!` goes before the fields (the design's rule: a
          warning can change your decision, so it is read first). The one under
          the token stays under it: its words point at "the token value above".
          The token made is shown in read-only fields, to be selected and copied. */}
      {created != null ? (
        <DialogForm>
          <DialogPair>
            <MRow label="Username">{(id) => <Input id={id} className={df.readOnly} value={created.username} readOnly />}</MRow>
            <MRow label="Token Name">
              {(id) => <Input id={id} className={df.readOnly} value={created.tokenName} readOnly />}
            </MRow>
          </DialogPair>
          <MRow label="Token">{(id) => <Input id={id} mono className={df.readOnly} value={created.token} readOnly />}</MRow>
          <Warning>{TOKEN_SHOWN_ONCE}</Warning>
        </DialogForm>
      ) : loading ? (
        <Loading />
      ) : (
        <DialogForm>
          <Warning>{TOKEN_PRIVILEGES}</Warning>
          <DialogPair>
            <MRow label="Username">
              {(id) => (
                <Select id={id} value={user} onChange={(e) => setUser(e.target.value)}>
                  {users.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </Select>
              )}
            </MRow>
            <MRow label="Token Name">
              {(id) => (
                <Input
                  id={id}
                  value={name}
                  placeholder="token name"
                  maxLength={255}
                  onChange={(e) => setName(e.target.value)}
                />
              )}
            </MRow>
          </DialogPair>
        </DialogForm>
      )}
    </Dialog>
  )
}
