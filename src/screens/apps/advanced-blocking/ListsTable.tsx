import { useContext, useState, type KeyboardEvent } from 'react'
import { ListSizesContext, sizeOf, sizeReadText, sizeText } from '../../blocking/list-sizes'
import { Button } from '../../../ui/Button'
import { CodeArea } from '../../../ui/CodeArea'
import { ExpandAll, ExpandGroup, useDetails } from '../../../ui/ExpandAll'
import { Field, Input, Select } from '../../../ui/Field'
import { Icon } from '../../../ui/Icon'
import { Panel, Body } from '../../../ui/Panel'
import { Radios } from '../../../ui/PanelForm'
import { Tag } from '../../../ui/Tag'
import { UrlText } from '../../../ui/UrlText'
import type { ListKind, ListPatch, ListRow } from './config-model'
import { ListsAsText } from './ListsAsText'
import type { TextEntry } from './lists-text'
import type { Problem } from './validate'
import { FieldMessages, counted, fieldAttrs, fieldStyles, problemsAt } from './EditorField'
import styles from './ListsTable.module.css'

/*
The `Lists` panel of a group: the add row and one row per list URL. All of it takes
props; the group's lists are the model's, in file order inside each kind.

Every word here is OURS (upstream has only a JSON box for this app): the panel title
`Lists`; the five kinds `Block: domain list`, `Block: regex list`, `Block and allow:
AdBlock list`, `Allow: domain list`, `Allow: regex list`; `Kind of list`, `List URL`
and its placeholder, `Add`; `This group has no lists. Its domains and patterns above
still apply.`; the row's `Block`, `Allow`, `Domains`, `Regex`, `AdBlock`, `Own answer`,
`Empty URL`; `Remove <url>`, `Details for <url>`, `URL of <url>`, `Answer for <url>`,
`Addresses for <url>`, where a second row with the same URL adds ` (2)` and a row with
none says `empty URL`, so a row's name is always its own; `Empty: this list uses the group's addresses.`, `Use the group's answer`,
`NXDOMAIN`, `These addresses`; `An allow list only has its URL.`; the count under the
addresses; the details' field labels `URL` and `Note`, `Note for <url>` and `Saved in
the config as a comment above this URL.`.

A row's note is what the comments by its URL say (for #45, `config-model.ts`): under
the URL in the row, always drawn, and a field of its own in the details.

A row with a problem it may draw opens by itself, or the message would be in a closed
row while the save bar counts it. It does not close again while it is being fixed:
the first keystroke pins it, so the field keeps its focus when the problem goes away.
*/

const KINDS: { key: ListKind; label: string; tone: 'block' | 'allow'; word: string }[] = [
  { key: 'blockListUrls', label: 'Block: domain list', tone: 'block', word: 'Domains' },
  { key: 'regexBlockListUrls', label: 'Block: regex list', tone: 'block', word: 'Regex' },
  { key: 'adblockListUrls', label: 'Block and allow: AdBlock list', tone: 'block', word: 'AdBlock' },
  { key: 'allowListUrls', label: 'Allow: domain list', tone: 'allow', word: 'Domains' },
  { key: 'regexAllowListUrls', label: 'Allow: regex list', tone: 'allow', word: 'Regex' },
]

const ANSWERS = [
  { value: 'group', label: "Use the group's answer" },
  { value: 'nx', label: 'NXDOMAIN' },
  { value: 'addresses', label: 'These addresses' },
]

/** The name each row goes by, in the order drawn. Two rows never share one. */
function rowNames(rows: ListRow[]): string[] {
  const seen = new Map<string, number>()
  return rows.map((r) => {
    const base = r.url.trim() === '' ? 'empty URL' : r.url
    const n = (seen.get(base) ?? 0) + 1
    seen.set(base, n)
    return n === 1 ? base : `${base} (${n})`
  })
}

type RowPatch = ListPatch

/** What `Edit lists as text` applies: the URLs and notes of each kind it changed. */
export type ListsChange = { kind: ListKind; entries: TextEntry[] }

interface ListsProps {
  lists: ListRow[]
  problems: Problem[]
  showProblems: boolean
  onAddList: (kind: ListKind, url: string) => void
  onChangeList: (listId: string, patch: RowPatch) => void
  onRemoveList: (listId: string) => void
  onReplaceLists: (changes: ListsChange[]) => void
}

/* The panel's rows are not a `ui/Table`, so they are their own group for the
   panel's `Expand all` (`ui/ExpandAll`). */
export function ListsTable(props: ListsProps) {
  return (
    <ExpandGroup>
      <Lists {...props} />
    </ExpandGroup>
  )
}

function Lists({ lists, problems, showProblems, onAddList, onChangeList, onRemoveList, onReplaceLists }: ListsProps) {
  const [kind, setKind] = useState<ListKind>('blockListUrls')
  const [url, setUrl] = useState('')
  const [asText, setAsText] = useState(false)

  const rows = KINDS.flatMap((k) => lists.filter((l) => l.kind === k.key))
  const names = rowNames(rows)

  function add() {
    const typed = url.trim()
    if (typed === '') return
    onAddList(kind, typed)
    setUrl('')
  }

  function onUrlKey(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key !== 'Enter') return
    // Enter must not submit whatever form the page wraps this in.
    e.preventDefault()
    add()
  }

  return (
    <Panel
      title="Lists"
      actions={
        <span className={styles.tools}>
          {/* It opens on the kind the add row has chosen (for #51). */}
          <Button size="sm" lead="edit" onClick={() => setAsText(true)}>
            Edit as text
          </Button>
          <ExpandAll label />
        </span>
      }
    >
      {asText && (
        <ListsAsText open onOpenChange={setAsText} lists={lists} initialKind={kind} onApply={onReplaceLists} />
      )}
      <Body>
        <div className={styles.add}>
          <Select aria-label="Kind of list" value={kind} onChange={(e) => setKind(e.target.value as ListKind)}>
            {KINDS.map((k) => (
              <option key={k.key} value={k.key}>
                {k.label}
              </option>
            ))}
          </Select>
          <Input
            mono
            aria-label="List URL"
            placeholder="https://.../hosts"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            onKeyDown={onUrlKey}
          />
          <Button lead="add" disabled={url.trim() === ''} onClick={add}>
            Add
          </Button>
        </div>
      </Body>
      {rows.length === 0 ? (
        <div className={styles.empty}>This group has no lists. Its domains and patterns above still apply.</div>
      ) : (
        <div className={styles.rows}>
          {rows.map((row, i) => (
            <Row
              key={row.id}
              row={row}
              name={names[i]}
              problems={problems}
              showProblems={showProblems}
              onChange={(patch) => onChangeList(row.id, patch)}
              onRemove={() => onRemoveList(row.id)}
            />
          ))}
        </div>
      )}
    </Panel>
  )
}

function Row({
  row,
  name,
  problems,
  showProblems,
  onChange,
  onRemove,
}: {
  row: ListRow
  name: string
  problems: Problem[]
  showProblems: boolean
  onChange: (patch: RowPatch) => void
  onRemove: () => void
}) {
  const kind = KINDS.find((k) => k.key === row.kind)
  const isBlock = kind?.tone === 'block'

  const urlShown = problemsAt(problems, row.id, 'url', showProblems)
  const addressesShown = problemsAt(problems, row.id, 'addresses', showProblems)
  /* Open because it was asked for, by its chevron or by the panel's `Expand all`,
     or held open by a message one of its fields has to show. */
  const [open, setAsked] = useDetails({ held: urlShown.length > 0 || addressesShown.length > 0 })
  /* What the server's log says the list holds (deviation 57, `blocking/list-sizes.ts`):
     for the URL as it is saved, so a row whose URL is being edited shows none. */
  const size = sizeOf(useContext(ListSizesContext), 'app', row.url)

  /* Normally only for `These addresses`, and for anything a message has to be drawn
     under: a problem on a field that is not there is a problem nobody can see. */
  const showAddresses = (isBlock && row.answer === 'addresses') || addressesShown.length > 0

  function edit(patch: RowPatch) {
    setAsked(true)
    onChange(patch)
  }

  return (
    <div className={styles.row}>
      <div className={styles.head}>
        <span className={`${styles.kind} ${isBlock ? fieldStyles.block : fieldStyles.allow}`}>
          <Icon name={isBlock ? 'blocked' : 'allowed'} size={14} />
          {isBlock ? 'Block' : 'Allow'}
        </span>
        <span className={styles.word}>{kind?.word}</span>
        <span className={styles.url} title={row.url}>
          {row.url.trim() === '' ? 'Empty URL' : <UrlText url={row.url} />}
        </span>
        {row.answer !== 'group' && <Tag>Own answer</Tag>}
        {size != null && <span className={styles.size}>{sizeText(size)}</span>}
        <span className={styles.actions}>
          <Button size="sm" icon aria-label={`Remove ${name}`} onClick={onRemove}>
            <Icon name="trash" size={14} />
          </Button>
          <Button size="sm" icon aria-label={`Details for ${name}`} aria-expanded={open} onClick={() => setAsked(!open)}>
            <Icon name={open ? 'chevronDown' : 'chevronRight'} size={14} />
          </Button>
        </span>
      </div>
      {row.note.trim() !== '' && <p className={styles.note}>{row.note}</p>}
      {open && (
        <div className={styles.details}>
          {/* Two text fields need telling apart: each has its label on screen, and the
              name it goes by still says whose it is. */}
          <Field label="URL" id={fieldAttrs(row.id, 'url', urlShown).id}>
            {() => (
              <>
                <Input
                  mono
                  aria-label={`URL of ${name}`}
                  className={fieldStyles.input}
                  value={row.url}
                  onChange={(e) => edit({ url: e.target.value })}
                  {...fieldAttrs(row.id, 'url', urlShown)}
                />
                <FieldMessages target={row.id} field="url" shown={urlShown} />
              </>
            )}
          </Field>
          <Field label="Note">
            {(id) => (
              <>
                <Input
                  id={id}
                  aria-label={`Note for ${name}`}
                  className={fieldStyles.input}
                  value={row.note}
                  onChange={(e) => edit({ note: e.target.value })}
                />
                <p className={styles.help}>Saved in the config as a comment above this URL.</p>
              </>
            )}
          </Field>
          {size != null && (
            <p className={styles.help}>{`Last read ${sizeReadText(size)}: ${sizeText(size)}.`}</p>
          )}
          {isBlock ? (
            <div className={styles.radios} role="radiogroup" aria-label={`Answer for ${name}`}>
              <Radios
                name={`ab-${row.id}-answer`}
                value={row.answer}
                options={ANSWERS}
                onChange={(v) => edit({ answer: v as ListRow['answer'] })}
              />
            </div>
          ) : (
            <p className={styles.help}>An allow list only has its URL.</p>
          )}
          {showAddresses && (
            <div>
              <CodeArea
                aria-label={`Addresses for ${name}`}
                className={fieldStyles.shortArea}
                value={row.addresses}
                onChange={(e) => edit({ addresses: e.target.value })}
                status={counted(row.addresses, 'address', 'addresses')}
                {...fieldAttrs(row.id, 'addresses', addressesShown)}
              />
              <FieldMessages target={row.id} field="addresses" shown={addressesShown} />
              {/* App.cs:785-786: no address of its own falls back to the group's. */}
              {isBlock && row.answer === 'addresses' && row.addresses.trim() === '' && (
                <p className={styles.help}>Empty: this list uses the group's addresses.</p>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
