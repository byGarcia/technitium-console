import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import {
  activateKskDnsKey,
  addPrivateKey,
  convertToNSEC,
  convertToNSEC3,
  deletePrivateKey,
  getProperties,
  planNxProof,
  publishAllPrivateKeys,
  retireDnsKey,
  rolloverDnsKey,
  updateDnsKeyTtl,
  updateNSEC3Params,
  updatePrivateKey,
  type Algorithm,
  type PrivateKey,
  type NxProof,
  type DnssecPropertiesData as Properties,
  type KeyKind,
} from '../../../api/dnssec'
import { Alert } from '../../../ui/Alert'
import { Button } from '../../../ui/Button'
import { Dialog } from '../../../ui/Dialog'
import { Field, Input, Select, Textarea } from '../../../ui/Field'
import { Loading } from '../../../ui/Empty'
import { minuteStamp as shortDate } from '../../../lib/dates'
import {
  ALGORITHMS,
  ECDSA_CURVES,
  EDDSA_CURVES,
  GENERATIONS,
  HASHES_RSA,
  NX_PROOFS,
  RSA_KEY_SIZES,
  KEY_TYPES,
  KEY_STATE_TONE,
  addKeyRollover,
  curveFor,
} from './dnssec-options'
import type { Notice, Confirmation } from '../types'
import tbl from '../../../ui/Table.module.css'
import l from './layout.module.css'
import styles from './DnssecProperties.module.css'
import { Tag } from '../../../ui/Tag'
import { External } from '../../../ui/External'
import { RFC_NSEC3_ITERATIONS, RFC_NSEC3_SALT } from '../references'
import { ExpandAll, useDetails } from '../../../ui/ExpandAll'
import { RowAction, Th, useSort, type Keys, Table } from '../../../ui/Table'
import { noticeFromFailure } from '../../../lib/notice'
import { Notifier } from '../../../ui/Notifier'

/*
`modalDnssecProperties` (zone.js:6799-7400). It is the project's liveliest
screen: nine different actions on the keys, each with its own alert.

Two things that are replicated and come as a surprise:

  · **Which actions a key offers depends on its state AND on its type.** A ZSK in
    any active state shows the automatic rollover field; a KSK, never.
    "Activate" only exists for a `Ready` key. And a key that is already retiring
    (`isRetiring`) offers nothing.

  · **The proof-of-non-existence "Change" button sometimes calls nobody** and
    still draws the success alert. The decision table is in
    `api/dnssec.ts::planNxProof`, tested separately.
*/


/* `sortTable('tableDnssecPropertiesPrivateKeysBody', 0..5)`. The sixth column,
   Rollover (days), is in each key's Details since 2026-11-06, so it no longer
   sorts. */
const KEYS: Keys<PrivateKey> = {
  keyTag: (k) => k.keyTag,
  keyType: (k) => k.keyType,
  algorithm: (k) => `${k.algorithm} (${k.algorithmNumber})`,
  state: (k) => k.state,
  changed: (k) => k.stateChangedOn,
}

export function DnssecProperties({
  zone,
  open,
  token,
  node = '',
  onClose,
  onConfirm,
  onChanged2,
}: {
  zone: string
  open: boolean
  token: string | null
  node?: string
  onClose: () => void
  onConfirm: (c: Confirmation) => void
  /** The zone has to be re-read: signing and changing the proof touch its records. */
  onChanged2: () => void
}) {
  const [props, setProps] = useState<Properties | null>(null)
  const [notice, setNotice] = useState<Notice | null>(null)
  const [loading, setLoading] = useState(false)
  const [busy, setBusy] = useState(false)

  const [nxProof, setNxProof] = useState<NxProof>('NSEC')
  const [iterations, setIterations] = useState('0')
  const [saltLength, setSaltLength] = useState('0')
  const [dnsKeyTtl, setDnsKeyTtl] = useState('3600')
  const [rollovers, setRollovers] = useState<Record<number, string>>({})

  const [adding, setAdding] = useState(false)
  const [newKey, setNewKey] = useState(initialNewKey)

  /* Only the latest read's answer is applied: the dialog stays mounted, and closed
     and opened again for another zone with a read in flight, the older answer would
     fill it with the other zone's keys (as `blocking/Rules.tsx`). */
  const asked = useRef(0)
  const load = useCallback(async () => {
    const mine = ++asked.current
    setLoading(true)
    const outcome = await getProperties(token, zone, node)
    if (mine !== asked.current) return
    setLoading(false)

    if (outcome.kind !== 'ok') {
      setNotice(noticeFromFailure(outcome))
      return
    }
    const r = outcome.data

    setProps(r)
    setDnsKeyTtl(String(r.dnsKeyTtl))
    setRollovers(Object.fromEntries(r.dnssecPrivateKeys.map((k) => [k.keyTag, String(k.rolloverDays)])))

    if (r.dnssecStatus === 'SignedWithNSEC3') {
      setNxProof('NSEC3')
      setIterations(String(r.nsec3Iterations ?? 0))
      setSaltLength(String(r.nsec3SaltLength ?? 0))
    } else {
      setNxProof('NSEC')
      setIterations('0')
      setSaltLength('0')
    }
  }, [token, zone, node])

  useEffect(() => {
    if (!open) return
    setNotice(null)
    setAdding(false)
    setNewKey(initialNewKey())
    void load()
  }, [open, load])

  /** Runs it, draws the literal alert and reloads if needed. */
  async function action(
    fn: () => Promise<{ kind: string; message?: string }>,
    success: Notice,
    options: { reload?: boolean; reloadZone?: boolean } = {},
  ) {
    setBusy(true)
    const outcome = await fn()
    setBusy(false)

    if (outcome.kind !== 'ok') {
      setNotice(noticeFromFailure(outcome))
      return
    }

    if (options.reload !== false) await load()
    if (options.reloadZone) onChanged2()
    setNotice(success)
  }

  function saveRollover(k: PrivateKey) {
    void action(
      () => updatePrivateKey(token, zone, k.keyTag, rollovers[k.keyTag] ?? '0', node),
      {
        type: 'success',
        title: 'Updated!',
        text: 'The DNSKEY automatic rollover config was updated successfully.',
      },
      // Upstream does NOT refresh the table here: it only draws the alert.
      { reload: false },
    )
  }

  function deleteKey(k: PrivateKey) {
    onConfirm({
      title: 'Delete Private Key',
      text: `Are you sure to permanently delete the private key (${k.keyTag})?`,
      label: 'Delete',
      danger: true,
      action: () =>
        action(() => deletePrivateKey(token, zone, k.keyTag, node), {
          type: 'success',
          title: 'Private Key Deleted!',
          text: 'The DNSSEC private key was deleted successfully.',
        }),
    })
  }

  function activate(k: PrivateKey) {
    onConfirm({
      title: 'Activate KSK',
      text: `Are you sure you want to activate the KSK DNS Key (${k.keyTag})?`,
      label: 'Activate',
      action: () =>
        action(() => activateKskDnsKey(token, zone, k.keyTag, node), {
          type: 'success',
          title: 'Activated!',
          text: 'The KSK DNS Key was activated successfully.',
        }),
    })
  }

  function rollover(k: PrivateKey) {
    onConfirm({
      title: 'Rollover DNS Key',
      text: `Are you sure you want to rollover the DNS Key (${k.keyTag})?`,
      label: 'Rollover',
      action: () =>
        action(() => rolloverDnsKey(token, zone, k.keyTag, node), {
          type: 'success',
          title: 'Rollover Done!',
          text: 'The DNS Key was rolled over successfully.',
        }),
    })
  }

  function retire(k: PrivateKey) {
    onConfirm({
      title: 'Retire DNS Key',
      text: `Are you sure you want to retire the DNS Key (${k.keyTag})?`,
      label: 'Retire',
      action: () =>
        action(() => retireDnsKey(token, zone, k.keyTag, node), {
          type: 'success',
          title: 'DNS Key Retired!',
          text: 'The DNS Key was retired successfully.',
        }),
    })
  }

  function publishAll() {
    onConfirm({
      title: 'Publish All Keys',
      text: 'Are you sure you want to publish all generated DNSSEC private keys?',
      label: 'Publish',
      action: () =>
        action(() => publishAllPrivateKeys(token, zone, node), {
          type: 'success',
          title: 'Keys Published!',
          text: 'All the generated DNSSEC private keys were published successfully.',
        }),
    })
  }

  function addKey() {
    void action(
      () =>
        addPrivateKey(
          token,
          zone,
          {
            keyType: newKey.keyType,
            algorithm: newKey.algorithm,
            hashAlgorithm: newKey.hashAlgorithm,
            keySize: newKey.keySize,
            curve: curveFor(newKey.algorithm, newKey),
            pemPrivateKey: newKey.generation === 'UseSpecified' ? newKey.pem : '',
            rolloverDays: newKey.rolloverDays,
          },
          node,
        ),
      { type: 'success', title: 'Key Added!', text: 'The DNSSEC private key was added successfully.' },
    ).then(() => {
      setAdding(false)
      setNewKey(initialNewKey())
    })
  }

  function changeProof() {
    if (props == null) return

    const current: NxProof = props.dnssecStatus === 'SignedWithNSEC3' ? 'NSEC3' : 'NSEC'
    const plan = planNxProof(
      current,
      nxProof,
      { iterations: String(props.nsec3Iterations ?? 0), saltLength: String(props.nsec3SaltLength ?? 0) },
      { iterations, saltLength },
    )

    const success: Notice = {
      type: 'success',
      title: 'Proof Changed!',
      text: 'The proof of non-existence was changed successfully.',
    }

    // With no real change nobody is called… and the success alert comes out anyway.
    if (plan.action === 'none') {
      setNotice(success)
      return
    }

    onConfirm({
      title: 'Change Proof of Non-Existence',
      text: 'Are you sure you want to change the proof of non-existence options for the zone?',
      label: 'Change',
      action: () =>
        action(
          () => {
            if (plan.action === 'convertToNSEC') return convertToNSEC(token, zone, node)
            if (plan.action === 'convertToNSEC3') {
              return convertToNSEC3(token, zone, plan.iterations, plan.saltLength, node)
            }
            return updateNSEC3Params(token, zone, plan.iterations, plan.saltLength, node)
          },
          success,
          { reloadZone: true },
        ),
    })
  }

  function saveTtl() {
    void action(
      () => updateDnsKeyTtl(token, zone, dnsKeyTtl, node),
      { type: 'success', title: 'TTL Updated!', text: 'The DNSKEY TTL was updated successfully.' },
      { reload: false },
    )
  }

  const keys = props?.dnssecPrivateKeys ?? []
  const { rows: visibleKeys, sort, toggle } = useSort(KEYS, keys)
  const hasGenerated = keys.some((k) => k.state === 'Generated')
  const notes = stateNotes(keys)

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => !o && onClose()}
      size="wide"
      title={`DNSSEC Properties - ${zone === '.' ? '<root>' : zone}`}
    >
      <Notifier notice={notice} onClose={() => setNotice(null)} />

      {loading && props == null ? (
        <Loading>Loading DNSSEC properties…</Loading>
      ) : (
        <div className={l.content}>
          <section className={l.section}>
            {/* The keys: the console's data table, one line per key (2026-11-06).
                Its actions are the row's icon buttons with their names in the
                tooltip; the date a key moves on ("ready by", "active by") and the
                ZSK's automatic rollover field are under the row's Details. With
                all seven columns on the line the table asked about 950 px against
                the dialog's 828, so every key stood as a block of three lines. */}
            <Table
              stack
              isEmpty={visibleKeys.length === 0}
              emptyText="No Key Found"
              columns={6}
              header={
                <>
                  <Th field="keyTag" sort={sort} onSort={toggle}>Key Tag</Th>
                  <Th field="keyType" sort={sort} onSort={toggle}>Key Type</Th>
                  <Th field="algorithm" sort={sort} onSort={toggle}>Algorithm</Th>
                  <Th field="state" sort={sort} onSort={toggle}>State</Th>
                  <Th field="changed" sort={sort} onSort={toggle}>
                    State Changed
                  </Th>
                  <th className={tbl.actionsCell}><ExpandAll /></th>
                </>
              }
            >
              {visibleKeys.map((k) => (
                <KeyRow
                  key={k.keyTag}
                  privateKey={k}
                  busy={busy}
                  rollover={rollovers[k.keyTag] ?? String(k.rolloverDays)}
                  onRollover={(v) => setRollovers((r) => ({ ...r, [k.keyTag]: v }))}
                  onSaveRollover={() => saveRollover(k)}
                  onDelete={() => deleteKey(k)}
                  onActivate={() => activate(k)}
                  onRolloverNow={() => rollover(k)}
                  onRetire={() => retire(k)}
                />
              ))}
            </Table>

            {notes.map((n) => (
              <Alert key={n} type="info" title="Note!">
                {NOTE_TEXT[n]}
              </Alert>
            ))}

            <div className={l.acts}>
              <Button lead="add" aria-expanded={adding} onClick={() => setAdding((v) => !v)}>
                Add Private Key
              </Button>
              <Button lead="upload" disabled={!hasGenerated || busy} onClick={publishAll}>
                Publish All Keys
              </Button>
            </div>

            {adding && (
              <div className={l.block}>
                <div className={l.title}>Add Private Key</div>

                {/* What the key is: its type, its algorithm and the algorithm's hash or curve. */}
                <div className={l.row3}>
                  <Field label="Key Type">
                    {(id) => (
                      <Select
                        id={id}
                        value={newKey.keyType}
                        onChange={(e) => {
                          const keyType = e.target.value as KeyKind
                          setNewKey((k) => ({ ...k, keyType, rolloverDays: addKeyRollover(keyType, k.generation) }))
                        }}
                      >
                        {KEY_TYPES.map((t) => (
                          <option key={t.value} value={t.value}>
                            {t.label}
                          </option>
                        ))}
                      </Select>
                    )}
                  </Field>

                  <Field label="Algorithm">
                    {(id) => (
                      <Select
                        id={id}
                        value={newKey.algorithm}
                        onChange={(e) => {
                          const algorithm = e.target.value as Algorithm
                          setNewKey((k) => ({ ...k, algorithm }))
                        }}
                      >
                        {ALGORITHMS.map((a) => (
                          <option key={a.value} value={a.value}>
                            {a.label}
                          </option>
                        ))}
                      </Select>
                    )}
                  </Field>

                  {newKey.algorithm === 'RSA' ? (
                    <Field label="Hash Algorithm">
                      {(id) => (
                        <Select
                          id={id}
                          value={newKey.hashAlgorithm}
                          onChange={(e) => setNewKey((k) => ({ ...k, hashAlgorithm: e.target.value }))}
                        >
                          {HASHES_RSA.map((h) => (
                            <option key={h.value} value={h.value}>
                              {h.label}
                            </option>
                          ))}
                        </Select>
                      )}
                    </Field>
                  ) : (
                    <Field label={newKey.algorithm === 'EDDSA' ? 'EdDSA Curve' : 'ECDSA Curve'}>
                      {(id) => (
                        <Select
                          id={id}
                          value={curveFor(newKey.algorithm, newKey)}
                          onChange={(e) => {
                            const v = e.target.value
                            setNewKey((k) => (k.algorithm === 'EDDSA' ? { ...k, eddsaCurve: v } : { ...k, ecdsaCurve: v }))
                          }}
                        >
                          {(newKey.algorithm === 'EDDSA' ? EDDSA_CURVES : ECDSA_CURVES).map((c) => (
                            <option key={c.value} value={c.value}>
                              {c.label}
                            </option>
                          ))}
                        </Select>
                      )}
                    </Field>
                  )}
                </div>

                <div className={l.title} id="addKeyGenerationLabel">Key Generation</div>
                <div className={l.across} role="radiogroup" aria-labelledby="addKeyGenerationLabel">
                  {GENERATIONS.map((g) => (
                    <label key={g.value} className={l.check}>
                      <input
                        type="radio"
                        name="addKeyGeneration"
                        checked={newKey.generation === g.value}
                        onChange={() =>
                          // zone.js:501-526: the rollover follows, and the PEM is cleared.
                          setNewKey((k) => ({
                            ...k,
                            generation: g.value,
                            pem: '',
                            rolloverDays: addKeyRollover(k.keyType, g.value),
                          }))
                        }
                      />
                      {g.label}
                    </label>
                  ))}
                </div>

                {/* The key's size or its PEM (one or the other), then the rollover. */}
                {((newKey.algorithm === 'RSA' && newKey.generation === 'Automatic') ||
                  newKey.generation === 'UseSpecified' ||
                  newKey.keyType === 'ZoneSigningKey') && (
                  <div className={l.row2}>
                    {newKey.algorithm === 'RSA' && newKey.generation === 'Automatic' && (
                      <Field label="Key Size">
                        {(id) => (
                          <div className={l.inline}>
                            <Select
                              id={id}
                              className={l.short}
                              value={newKey.keySize}
                              onChange={(e) => setNewKey((k) => ({ ...k, keySize: e.target.value }))}
                            >
                              {RSA_KEY_SIZES.map((t) => (
                                <option key={t} value={t}>
                                  {t}
                                </option>
                              ))}
                            </Select>
                            <span className={l.suffix}>bits</span>
                          </div>
                        )}
                      </Field>
                    )}

                    {newKey.generation === 'UseSpecified' && (
                      <div className={l.field}>
                        <Field label="Private Key">
                          {(id) => (
                            <Textarea
                              placeholder={`-----BEGIN PRIVATE KEY-----
MII...
-----END PRIVATE KEY-----`}
                              id={id}
                              mono
                              className={l.area}
                              spellCheck={false}
                              value={newKey.pem}
                              onChange={(e) => setNewKey((k) => ({ ...k, pem: e.target.value }))}
                            />
                          )}
                        </Field>
                        <div className={l.help}>Enter a private key in PEM format.</div>
                      </div>
                    )}

                    {/* Only a ZSK has an automatic rollover (zone.js:448-466). */}
                    {newKey.keyType === 'ZoneSigningKey' && (
                      <div className={l.field}>
                        <Field label="Automatic Key Rollover">
                          {(id) => (
                            <div className={l.inline}>
                              <Input
                                placeholder="days"
                                id={id}
                                mono
                                className={l.short}
                                value={newKey.rolloverDays}
                                onChange={(e) => setNewKey((k) => ({ ...k, rolloverDays: e.target.value }))}
                              />
                              <span className={l.suffix}>
                                days (valid range 0-365; default 30; set 0 to disable)
                              </span>
                            </div>
                          )}
                        </Field>
                        <div className={l.help}>
                          The frequency at which the DNS Server must automatically rollover the key.
                        </div>
                      </div>
                    )}
                  </div>
                )}

                <div className={l.acts}>
                  <Button variant="primary" disabled={busy} onClick={addKey}>
                    Add Key
                  </Button>
                </div>
              </div>
            )}
          </section>

          <section className={l.section}>
            <div className={l.title}>Proof of Non-Existence</div>
            <div className={l.choices}>
              {NX_PROOFS.map((n) => (
                <div key={n.value} className={l.choice}>
                  <label className={l.check}>
                    <input
                      type="radio"
                      name="propsNxProof"
                      checked={nxProof === n.value}
                      onChange={() => setNxProof(n.value as NxProof)}
                    />
                    {n.label}
                  </label>
                  <div className={l.help}>{n.help}</div>
                </div>
              ))}
            </div>

            {nxProof === 'NSEC3' && (
              <div className={l.row2}>
                <div className={l.field}>
                  <Field label="NSEC3 Iterations">
                    {(id) => (
                      <div className={l.inline}>
                        <Input
                          placeholder="iterations"
                          id={id}
                          mono
                          className={l.short}
                          value={iterations}
                          onChange={(e) => setIterations(e.target.value)}
                        />
                        <span className={l.suffix}>(valid range 0-50, recommended 0)</span>
                      </div>
                    )}
                  </Field>
                  <div className={l.help}>
                    The number of iterations used by NSEC3 for hashing the domain names. It is
                    recommended to use 0 iterations since more iterations will increase computational
                    costs for both the DNS Server and resolver while not providing much value against
                    &quot;zone walking&quot; [<External href={RFC_NSEC3_ITERATIONS}>RFC 9276</External>].
                  </div>
                </div>
                <div className={l.field}>
                  <Field label="NSEC3 Salt Length">
                    {(id) => (
                      <div className={l.inline}>
                        <Input
                          placeholder="length"
                          id={id}
                          mono
                          className={l.short}
                          value={saltLength}
                          onChange={(e) => setSaltLength(e.target.value)}
                        />
                        <span className={l.suffix}>bytes (valid range 0-32, recommended 0)</span>
                      </div>
                    )}
                  </Field>
                  <div className={l.help}>
                    The number of bytes of random salt to generate to be used with the NSEC3 hash
                    computation. It is recommended to not use salt by setting the length to 0
                    [<External href={RFC_NSEC3_SALT}>RFC 9276</External>].
                  </div>
                </div>
              </div>
            )}

            <div className={l.acts}>
              <Button disabled={busy} onClick={changeProof}>
                Change
              </Button>
            </div>
          </section>

          <section className={l.section}>
            <div className={l.field}>
              <Field label="DNSKEY TTL">
                {(id) => (
                  <div className={l.inline}>
                    <Input
                      placeholder="ttl"
                      id={id}
                      mono
                      className={l.short}
                      value={dnsKeyTtl}
                      onChange={(e) => setDnsKeyTtl(e.target.value)}
                    />
                    <span className={l.suffix}>seconds (default 3600/1h)</span>
                    <Button disabled={busy} onClick={saveTtl}>
                      Update TTL
                    </Button>
                  </div>
                )}
              </Field>
              <div className={l.help}>
                The TTL value to be used for DNSKEY records. A lower value will allow quicker addition
                or rollover to a new DNS Key at the cost of increased frequency of DNSKEY queries by
                resolvers.
              </div>
            </div>
            {/* index.html, under the DNSKEY TTL. "the the" is upstream's. */}
            <Alert type="warning" title="Warning!">
              You MUST wait for at least the number of seconds specified by the the old TTL value to
              elapse before making any changes to the DNS keys above to ensure that all recursive
              resolvers would have expired the DNSKEY records from its cache. For example, if the old
              TTL value was 3600, then you must wait for 3600 seconds (1 hour) to pass before making
              any changes to the DNS keys.
            </Alert>
          </section>
        </div>
      )}
    </Dialog>
  )
}

interface NewKey {
  keyType: KeyKind
  algorithm: Algorithm
  hashAlgorithm: string
  ecdsaCurve: string
  eddsaCurve: string
  keySize: string
  generation: string
  pem: string
  rolloverDays: string
}

function initialNewKey(): NewKey {
  return {
    keyType: 'KeySigningKey',
    algorithm: 'ECDSA',
    hashAlgorithm: 'SHA256',
    ecdsaCurve: 'P256',
    eddsaCurve: 'ED25519',
    // zone.js:6915 and 6920: 1024 bits, and no rollover for the KSK it opens with.
    keySize: '1024',
    generation: 'Automatic',
    pem: '',
    rolloverDays: '0',
  }
}

/**
 * Which buttons a key offers. **`isRetiring` switches everything off**: a key
 * that is already retiring takes no action at all (zone.js:6906-6930).
 */
export function keyActions(k: PrivateKey): {
  remove: boolean
  activate: boolean
  rollover: boolean
  retire: boolean
  automaticRollover: boolean
} {
  const zsk = k.keyType === 'ZoneSigningKey'
  const inProgress = ['Generated', 'Published', 'Ready', 'Active'].includes(k.state)

  return {
    remove: k.state === 'Generated',
    activate: k.state === 'Ready' && !k.isRetiring,
    rollover: (k.state === 'Ready' || k.state === 'Active') && !k.isRetiring,
    retire: (k.state === 'Ready' || k.state === 'Active') && !k.isRetiring,
    // Only ZSKs have automatic rollover, and only while they are in flight.
    automaticRollover: zsk && inProgress && !k.isRetiring,
  }
}

type StateNote = 'readyBy' | 'activeBy' | 'retiredRevoked'

/*
The three footnotes under the keys, each shown when some key is in its state
(zone.js:7024-7040): a Published KSK, a Ready KSK, a Retired or Revoked key of
either type. Upstream's own words, its `<code>` and `<b>` included
(index.html, `divDnssecPropertiesNote*`).
*/
export function stateNotes(keys: PrivateKey[]): StateNote[] {
  const notes: StateNote[] = []
  if (keys.some((k) => k.keyType === 'KeySigningKey' && k.state === 'Published')) notes.push('readyBy')
  if (keys.some((k) => k.keyType === 'KeySigningKey' && k.state === 'Ready')) notes.push('activeBy')
  if (keys.some((k) => k.state === 'Retired' || k.state === 'Revoked')) notes.push('retiredRevoked')
  return notes
}

const NOTE_TEXT: Record<StateNote, ReactNode> = {
  readyBy: (
    <>
      The Key State for a newly published Key Signing Key (KSK) must be <code>Ready</code> before you
      can add a DS record for it. Use the <b>View DS Info</b> option for more details on adding DS
      record.
    </>
  ),
  activeBy: (
    <>
      The Key State for a Key Signing Key (KSK) will automatically switch from <code>Ready</code> to{' '}
      <code>Active</code> once you have added DS record for it and the DNS Server is able to detect it.
      Use the <b>View DS Info</b> option for more details on adding DS record. If this is a private
      zone, then you should manually activate the KSK so that the DNS Server stops the detection
      process which queries for DS records periodically.
    </>
  ),
  retiredRevoked: (
    <>
      The keys with <code>Retired</code> or <code>Revoked</code> Key State will be automatically
      unpublished and removed when its safe to do so.
    </>
  ),
}

function KeyRow({
  privateKey: k,
  busy,
  rollover,
  onRollover,
  onSaveRollover,
  onDelete,
  onActivate,
  onRolloverNow,
  onRetire,
}: {
  privateKey: PrivateKey
  busy: boolean
  rollover: string
  onRollover: (v: string) => void
  onSaveRollover: () => void
  onDelete: () => void
  onActivate: () => void
  onRolloverNow: () => void
  onRetire: () => void
}) {
  const a = keyActions(k)
  const [open, setOpen] = useDetails()
  const detail = useId()
  /* The date the key moves on, when the server gives one: `ready by` wins, as
     upstream writes only one of the two (zone.js:6890-6900). */
  const next =
    k.stateReadyBy != null
      ? `(ready by: ${shortDate(k.stateReadyBy)})`
      : k.stateActiveBy != null
        ? `(active by: ${shortDate(k.stateActiveBy)})`
        : null

  return (
    <>
      <tr className={open ? styles.openRow : undefined}>
        <td className={`${tbl.lead} ${styles.tag}`}>{k.keyTag}</td>
        <td className={tbl.lead}>{k.keyType}</td>
        <td className={styles.nowrap}>
          {k.algorithm} <span className={styles.number}>({k.algorithmNumber})</span>
        </td>
        <td className={styles.nowrap}>
          <Tag tone={KEY_STATE_TONE[k.state] ?? 'neutral'}>{k.state}</Tag>
          {k.state === 'Active' && k.isRetiring ? ' (retiring)' : ''}
        </td>
        <td>
          <span className={styles.date}>{shortDate(k.stateChangedOn)}</span>
        </td>
        <td className={tbl.actionsCell}>
          {/* Each action as the row's icon button, its name in the tooltip;
              Details last, as on every table's row. */}
          <div className={tbl.actions}>
            {a.remove && <RowAction icon="trash" name="Delete" disabled={busy} onClick={onDelete} />}
            {a.activate && <RowAction icon="check" name="Activate" disabled={busy} onClick={onActivate} />}
            {a.rollover && <RowAction icon="refresh" name="Rollover" disabled={busy} onClick={onRolloverNow} />}
            {a.retire && <RowAction icon="power" name="Retire" disabled={busy} onClick={onRetire} />}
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
        <tr id={detail} className={styles.detailRow}>
          <td colSpan={6}>
            <dl className={styles.detail}>
              {next != null && (
                <div>
                  <dt>State Changed</dt>
                  <dd>
                    <span className={styles.date}>{shortDate(k.stateChangedOn)}</span>{' '}
                    <span className={styles.when}>{next}</span>
                  </dd>
                </div>
              )}
              <div>
                <dt>Rollover (days)</dt>
                <dd>
                  {a.automaticRollover ? (
                    <span className={styles.rollover}>
                      <Input
                        mono
                        className={styles.days}
                        aria-label={`Rollover days for ${k.keyTag}`}
                        placeholder="days"
                        value={rollover}
                        onChange={(e) => onRollover(e.target.value)}
                      />
                      <Button size="sm" disabled={busy} onClick={onSaveRollover}>
                        Save
                      </Button>
                    </span>
                  ) : (
                    <span className={styles.none}>—</span>
                  )}
                </dd>
              </div>
            </dl>
          </td>
        </tr>
      )}
    </>
  )
}
