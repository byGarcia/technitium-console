import { useId, useMemo, useState, type KeyboardEvent } from 'react'
import { Button } from '../../../ui/Button'
import { CodeArea } from '../../../ui/CodeArea'
import { Dialog } from '../../../ui/Dialog'
import { Icon } from '../../../ui/Icon'
import type { ListKind, ListRow } from './config-model'
import { listsToText, parseListsText, type TextEntry } from './lists-text'
import { fieldStyles } from './EditorField'
import styles from './ListsAsText.module.css'

/*
`Edit lists as text` (for #51): the lists of one group, a kind at a time, as plain
text to paste into or tidy up. Nothing reaches the group until `Apply`, and then only
the kinds whose URLs or notes changed (`replaceLists` in `config-model.ts`); after
that it is an unsaved change like any other, for the page's save bar.

The kinds are a column of tabs, Block above Allow, each with how many URLs its text
holds now and a dot when that differs from the group. Each kind keeps its own draft
while another is shown, so moving between them loses nothing.

OURS, every word (upstream has only a JSON box for this app): the title, `Apply`,
the column's `Block`, `Allow`, `Domains`, `Regex`, `AdBlock` (the row's words) and
`Kind of list`, `URLs of <kind>`, the help line, the placeholder, the count `<n>
URLs`, `Edited`, the stray note sentence and the own answer sentence.
*/

/* The kinds' full names are the `Kind of list` options of the panel (`ListsTable.tsx`). */
const LIST_KIND_LABELS: Record<ListKind, string> = {
  blockListUrls: 'Block: domain list',
  regexBlockListUrls: 'Block: regex list',
  adblockListUrls: 'Block and allow: AdBlock list',
  allowListUrls: 'Allow: domain list',
  regexAllowListUrls: 'Allow: regex list',
}

const ORDER: { tone: 'block' | 'allow'; kinds: { key: ListKind; word: string }[] }[] = [
  {
    tone: 'block',
    kinds: [
      { key: 'blockListUrls', word: 'Domains' },
      { key: 'regexBlockListUrls', word: 'Regex' },
      { key: 'adblockListUrls', word: 'AdBlock' },
    ],
  },
  {
    tone: 'allow',
    kinds: [
      { key: 'allowListUrls', word: 'Domains' },
      { key: 'regexAllowListUrls', word: 'Regex' },
    ],
  },
]
const KINDS = ORDER.flatMap((g) => g.kinds.map((k) => k.key))

const PLACEHOLDER = '// A note for the list under it\nhttps://example.com/hosts.txt'

function sameEntries(a: TextEntry[], b: TextEntry[]): boolean {
  return a.length === b.length && a.every((e, i) => e.url === b[i].url && e.note === b[i].note)
}

export function ListsAsText({
  open,
  onOpenChange,
  lists,
  initialKind,
  onApply,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  lists: ListRow[]
  initialKind: ListKind
  onApply: (changes: { kind: ListKind; entries: TextEntry[] }[]) => void
}) {
  const ids = useId()
  const of = (kind: ListKind) => lists.filter((l) => l.kind === kind)
  // The group as it was when the dialog opened, which is what Apply compares with.
  const [original] = useState(
    () => Object.fromEntries(KINDS.map((k) => [k, of(k).map((l) => ({ url: l.url, note: l.note.trim() }))])) as Record<ListKind, TextEntry[]>,
  )
  const [drafts, setDrafts] = useState(() => Object.fromEntries(KINDS.map((k) => [k, listsToText(of(k))])) as Record<ListKind, string>)
  const [active, setActive] = useState<ListKind>(initialKind)

  const parsed = useMemo(
    () => Object.fromEntries(KINDS.map((k) => [k, parseListsText(drafts[k])])) as Record<ListKind, ReturnType<typeof parseListsText>>,
    [drafts],
  )
  const edited = KINDS.filter((k) => !sameEntries(parsed[k].entries, original[k]))
  const current = parsed[active]
  const label = LIST_KIND_LABELS[active]
  const ownAnswers = of(active).filter((l) => l.answer !== 'group' && current.entries.some((e) => e.url === l.url)).length

  function apply() {
    onApply(edited.map((kind) => ({ kind, entries: parsed[kind].entries })))
    onOpenChange(false)
  }

  /* Up and down move between the tabs, as a vertical tab list does. */
  function onTabKey(e: KeyboardEvent<HTMLButtonElement>) {
    const step = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0
    if (step === 0) return
    e.preventDefault()
    const next = KINDS[(KINDS.indexOf(active) + step + KINDS.length) % KINDS.length]
    setActive(next)
    document.getElementById(`${ids}-tab-${next}`)?.focus()
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      /* Wide, though it holds no table: its lines are list URLs, often 70 characters
         and more, and at 720 the text column showed about 60 before scrolling sideways. */
      size="wide"
      title="Edit lists as text"
      close="Cancel"
      actions={
        <Button variant="primary" disabled={edited.length === 0} onClick={apply}>
          Apply
        </Button>
      }
    >
      <div className={styles.split}>
        <div className={styles.kinds} role="tablist" aria-orientation="vertical" aria-label="Kind of list">
          {ORDER.map((group) => (
            <div key={group.tone} className={styles.group}>
              <span className={`${styles.tone} ${group.tone === 'block' ? fieldStyles.block : fieldStyles.allow}`} aria-hidden="true">
                <Icon name={group.tone === 'block' ? 'blocked' : 'allowed'} size={13} />
                {group.tone === 'block' ? 'Block' : 'Allow'}
              </span>
              {group.kinds.map((k) => {
                const selected = k.key === active
                const count = parsed[k.key].entries.length
                return (
                  <button
                    key={k.key}
                    id={`${ids}-tab-${k.key}`}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    aria-controls={`${ids}-panel`}
                    aria-label={LIST_KIND_LABELS[k.key]}
                    tabIndex={selected ? 0 : -1}
                    className={styles.tab}
                    onClick={() => setActive(k.key)}
                    onKeyDown={onTabKey}
                  >
                    <span className={styles.word}>{k.word}</span>
                    {edited.includes(k.key) && <span className={styles.dot} title="Edited" />}
                    <span className={count === 0 ? `${styles.count} ${styles.zero}` : styles.count}>{count}</span>
                  </button>
                )
              })}
            </div>
          ))}
        </div>

        <div className={styles.pane} id={`${ids}-panel`} role="tabpanel" aria-labelledby={`${ids}-tab-${active}`}>
          <p className={styles.help}>
            One URL per line. A line that starts with <code>//</code> is a note for the URL under it.
          </p>
          <CodeArea
            key={active}
            aria-label={`URLs of ${label}`}
            className={styles.area}
            placeholder={PLACEHOLDER}
            value={drafts[active]}
            onChange={(e) => setDrafts((d) => ({ ...d, [active]: e.target.value }))}
            status={
              <>
                <span className={styles.figure}>{`${current.entries.length} ${current.entries.length === 1 ? 'URL' : 'URLs'}`}</span>
                {current.strayNotes > 0 && (
                  <span className={styles.warn}>
                    {current.strayNotes === 1
                      ? 'The last note has no URL under it and will not be kept.'
                      : `The last ${current.strayNotes} notes have no URL under them and will not be kept.`}
                  </span>
                )}
              </>
            }
          />
          {ownAnswers > 0 && (
            <p className={styles.help}>
              {ownAnswers === 1
                ? 'One of these lists has its own answer. It stays with its URL; change it in the list’s details.'
                : `${ownAnswers} of these lists have their own answer. Each stays with its URL; change it in the list’s details.`}
            </p>
          )}
        </div>
      </div>
    </Dialog>
  )
}
