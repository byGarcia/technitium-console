import {
  createContext, useCallback, useContext, useEffect, useMemo, useState,
  type CSSProperties, type Dispatch, type ReactNode, type SetStateAction,
} from 'react'
import { Button } from './Button'
import { Icon } from './Icon'
import { Tooltip } from './Tooltip'
import styles from './ExpandAll.module.css'

/*
`Expand all` and `Collapse all`: one button that opens or closes the Details of
every row under it (for #45, where it was asked for).

OURS, the two names included: upstream has no row that folds, so it has nothing to
open at once. It is the interface and nothing else: no request is made and nothing
is saved. Each row's own chevron keeps working as it did.

How the pieces meet, so that no screen has to count its rows:

  · A row keeps its own open state, with `useDetails()` where it had
    `useState(false)`. The hook tells the group it exists and whether it is open.
  · The group (`ExpandGroup`, which every `Table` already is) adds those up, so
    the button knows whether everything is open, and hands the rows the last
    press as an ORDER. A row that sees a new order takes it.
  · The button (`ExpandAll`) goes in the header cell over the rows' chevrons.

A row that arrives after a press (the next page, a refresh, a filter taken off)
starts as the last press left the others, so a table opened whole stays open
whole while it is paged through.

The button says what it will do, not what it did: `Collapse all` only while every
row is open, `Expand all` otherwise, a table half open included. With no row to
open it is disabled, never hidden (DESIGN.md, rule 2).
*/

/** One press of the button. Its identity is the press; `open` is what it asked for. */
interface Order {
  open: boolean
}

interface ForRows {
  order: Order | null
  count: (rows: number, open: number) => void
}

interface ForButton {
  rows: number
  allOpen: boolean
  press: () => void
}

const RowsContext = createContext<ForRows | null>(null)
const ButtonContext = createContext<ForButton | null>(null)

export function ExpandGroup({ children }: { children: ReactNode }) {
  const [order, setOrder] = useState<Order | null>(null)
  const [tally, setTally] = useState({ rows: 0, open: 0 })

  const count = useCallback((rows: number, open: number) => {
    setTally((t) => ({ rows: t.rows + rows, open: t.open + open }))
  }, [])

  const allOpen = tally.rows > 0 && tally.open === tally.rows
  /* Kept apart from the button's value: the tally changes with every row that
     opens, and the rows must not draw again for it. */
  const forRows = useMemo(() => ({ order, count }), [order, count])
  const forButton = useMemo(
    () => ({ rows: tally.rows, allOpen, press: () => setOrder({ open: !allOpen }) }),
    [tally.rows, allOpen],
  )

  return (
    <RowsContext.Provider value={forRows}>
      <ButtonContext.Provider value={forButton}>{children}</ButtonContext.Provider>
    </RowsContext.Provider>
  )
}

/**
 * A row's Details, open or not: `useState(false)` that also answers the group's
 * button. Outside a group it is exactly `useState(false)`.
 *
 * `has` is false for a row with nothing to open (it is not counted). `held` is
 * true while something else keeps the row open whatever was asked (a field of its
 * Details with a message to show): the row reads as open and counts as open.
 */
export function useDetails({ has = true, held = false }: { has?: boolean; held?: boolean } = {}): [
  boolean,
  Dispatch<SetStateAction<boolean>>,
] {
  const group = useContext(RowsContext)
  const order = group?.order ?? null
  const [asked, setAsked] = useState(() => order?.open ?? false)
  const [seen, setSeen] = useState(order)
  if (order !== seen) {
    setSeen(order)
    if (order != null) setAsked(order.open)
  }

  const open = asked || held
  const count = group?.count
  useEffect(() => {
    if (count == null || !has) return
    const one = open ? 1 : 0
    count(1, one)
    return () => count(-1, -one)
  }, [count, has, open])

  return [open, setAsked]
}

/*
The button itself, for a screen that keeps its open rows in one place (DHCP
Scopes and Leases, which open a row from the address bar) and so answers for
them without the group.

`label` writes the name beside the sign, where there is room for it: a panel's
header. In a table's header it is the sign alone, as the row actions under it
are, and the name is its tooltip; a table drawn as blocks writes it too
(`[data-stacked]` in the stylesheet), since a phone has no tooltip.

The written name is the stylesheet's, drawn from `aria-label`, and not a node: a
header cell that shows no word must not carry one in its text either, which is
what a table's labels and anything reading the headers go by.
*/
export function ExpandAllButton({
  allOpen,
  disabled = false,
  label = false,
  after = 0,
  onPress,
}: {
  allOpen: boolean
  disabled?: boolean
  label?: boolean
  /** How many row actions stand after the rows' chevron (a `⋮` menu: 1). */
  after?: number
  onPress: () => void
}) {
  const name = allOpen ? 'Collapse all' : 'Expand all'
  /* With its name written it is a panel's action, and is drawn as the panel's other
     actions are: the console's small button. No tooltip: it would say the name twice. */
  if (label) {
    return (
      <Button
        size="sm"
        lead="expandAll"
        data-expand-all
        data-open={allOpen}
        className={styles.turns}
        disabled={disabled}
        onClick={onPress}
      >
        {name}
      </Button>
    )
  }
  return (
    <Tooltip text={name} placement="top" describe={false}>
      <button
        type="button"
        data-expand-all
        data-open={allOpen}
        data-after={after > 0 ? after : undefined}
        style={after > 0 ? ({ '--after': after } as CSSProperties) : undefined}
        className={`${styles.all} ${styles.turns}`}
        aria-label={name}
        disabled={disabled}
        onClick={onPress}
      >
        <Icon name="expandAll" size={15} />
      </button>
    </Tooltip>
  )
}

/** The group's button: in the header cell over the rows' chevrons. */
export function ExpandAll({ label = false, after = 0 }: { label?: boolean; after?: number }) {
  const all = useContext(ButtonContext)
  if (all == null) return null
  return (
    <ExpandAllButton allOpen={all.allOpen} disabled={all.rows === 0} label={label} after={after} onPress={all.press} />
  )
}
