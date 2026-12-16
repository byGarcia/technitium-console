import { Button } from './Button'
import { useEffect, useLayoutEffect, useRef, useState, type ButtonHTMLAttributes, type KeyboardEvent as ReactKeyboardEvent, type ReactNode, type RefObject } from 'react'
import styles from './Menu.module.css'
import textStyles from './text.module.css'
import { Icon, type IconName } from './Icon'
import { RouteLink } from './RouteLink'
import type { Route } from '../app/route'
import { useTooltip } from './Tooltip'

/*
The `⋮` menu on each row. Upstream solves it with the Bootstrap 3 dropdown; here
it is a button with a list that closes on an outside click or on Escape.

It used to live inside Zones and now belongs to everyone, because the rule that
orders row actions needs it on every table: **destructive things go in here**. A
row cannot have a loose "Delete" next to a "Disable" (there are two hundred and
forty rows and this console has no undo anywhere), so deleting costs you opening
the menu. On a detail screen it does go outside: there you act on an object you
are looking at.

It deliberately does not use Radix: `DropdownMenu` would bring a new dependency
into `package.json` for a twenty-line component, and the project's primitives are
deliberately few.

And it is the ONLY menu. There was another one written by hand in the sidebar
(the account one) with its own list, its own styles and its own state, and what
it had forgotten was everything you cannot see by looking at it open: it did not
close on an outside click, nor on Escape, nor on scroll. Three behaviours already
solved here. The difference that was real (it hangs upwards from the foot of the
sidebar, aligned left, and its trigger is a wide row instead of a button) is the
two parameters below.
*/

/*
This is a real menu, and that is a contract rather than a label.

`role="menu"` promises a keyboard: arrows that move between items, `Home`/`End`,
one tab stop for the whole menu rather than one per item, and `Escape` that
closes it from anywhere inside and gives the focus back to the trigger. It was
carrying the role without any of that until 2026-09-07: twelve call sites
announcing a menu and handing over a pile of loose buttons.

The pattern is implemented **here**, once, and not at the call sites: items are
whatever the caller renders, so the menu finds them in the DOM when it opens and
gives them `role="menuitem"` and a roving `tabindex`. A call site that renders a
button gets a menu item for free, which is the only way twelve of them stay
consistent.

Disabled items keep their button role on purpose: they are announced, they are
not reachable, and skipping them in the arrow order is what the pattern asks for.

Upstream declares no menu roles at all (its Bootstrap dropdown is a `<ul>` of
links), so nothing here is owed to parity. It is owed to the role we chose.
*/
export function Menu({
  label,
  text,
  onOpen,
  anchor = 'right',
  asRow = false,
  quiet = false,
  icon = 'plus',
  size = 'sm',
  alignTo,
  rail = false,
  children,
}: {
  /**
   * The row trigger in the collapsed sidebar (#53): the initial alone, its text kept
   * for assistive technology and shown beside it on hover and focus.
   */
  rail?: boolean
  /** Accessible name; it is all there is when it carries no visible label. */
  label: string
  /** Visible text. Without it, the button is the compact `⋮` of a row. */
  text?: string
  /** A labelled trigger beside full-size buttons (a zone's Options and DNSSEC)
   *  takes their size; in a panel header or a row it stays small. */
  size?: 'md' | 'sm'
  /**
   * Fired on open, for the menu that needs to know the server state right before
   * showing its options. Upstream does the same with the Dashboard's blocking
   * menu (`main.js:2429`): it asks on open, not on render, because between the
   * two the setting may have changed in another tab.
   */
  onOpen?: () => void
  /** Which edge the list aligns to against the trigger. */
  anchor?: 'right' | 'left'
  /** The trigger fills the width of its column, with the label on the left. */
  asRow?: boolean
  /**
   * The compact `⋮` with no frame at rest, for a list where one menu repeats on
   * every short row (the Dashboard's tops, Blocking's top tables): fifteen framed
   * buttons weighed as much as the figures beside them. The frame comes back on
   * hover, on keyboard focus and while the menu is open, so the affordance is the
   * same; only the resting weight changes.
   */
  quiet?: boolean
  /**
   * The icon of the compact trigger, the `⋮` unless told otherwise. The DNS
   * Client's server list hangs a chevron off its field instead, because there the
   * menu stands for a dropdown, not for a row's actions.
   */
  icon?: IconName
  /**
   * Measure the list's edge from this element instead of the trigger, and open
   * at least as wide as it (and no wider than the window allows on that side,
   * since a field's entries can be long). For a trigger attached to a field: the list hangs
   * from the whole control, as a dropdown does, not from the arrow alone.
   */
  alignTo?: RefObject<HTMLElement | null>
  children: (close: () => void) => ReactNode
}) {
  const [open, setOpen] = useState(false)
  const [box, setBox] = useState<
    { right?: number; left?: number; top?: number; bottom?: number; maxHeight: number; minWidth?: number; maxWidth?: number } | null
  >(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const list = useRef<HTMLDivElement>(null)
  /*
  The compact trigger is only an icon, so it shows its name (`Actions for
  example.org`) in the console's tooltip, on hover and on focus. Its events go on
  the button itself and not on a wrapper: the row's actions group styles exactly
  one level down, and this button already sits one level down, inside the `div`.
  It never describes (the text is the name) and stays shut while the menu is open,
  so it cannot cover the list.
  */
  const tip = useTooltip({ text: label, placement: rail ? 'right' : 'top', anchor: trigger, describe: false, off: open })
  const compact = !asRow && text == null

  /*
  The list is `position: fixed`, measured from the trigger, and NOT absolute
  inside the row. Absolute did not work, because two containers clipped it at once: the
  segmented actions group, which carries `overflow: hidden` for its corners, and
  the table wrapper, which carries `overflow-x: auto`. So the menu opened and was
  not visible. It is the same reason `ui/Select` takes its list out fixed, and the
  same reason it closes on scroll.
  */
  /*
  And it opens wherever it fits. A long menu hanging off a low trigger spilled
  out the bottom: the Dashboard's blocking menu is nine options over a panel
  halfway down the screen, and the last three fell outside the window. With no way
  out, on top of that, because this menu closes on scroll.

  So if it does not fit below and there is more room above, it anchors by its
  bottom edge; and either way the available height is set as a cap, with the list
  scrolling inside. The second part is the belt: even if it fits on neither side
  (a very short window), every option is still reachable.
  */
  useLayoutEffect(() => {
    if (!open) { setBox(null); return }
    const r = trigger.current?.getBoundingClientRect()
    if (r == null) return

    const MARGIN = 8
    const below = window.innerHeight - r.bottom - MARGIN
    const above = r.top - MARGIN
    const a = alignTo?.current?.getBoundingClientRect() ?? r
    const edge2 = {
      ...(anchor === 'left' ? { left: a.left } : { right: window.innerWidth - a.right }),
      ...(alignTo ? { minWidth: a.width, maxWidth: (anchor === 'left' ? window.innerWidth - a.left : a.right) - MARGIN } : {}),
    }

    setBox(
      below < above && below < 240
        ? { ...edge2, bottom: window.innerHeight - r.top + 4, maxHeight: above }
        : { ...edge2, top: r.bottom + 4, maxHeight: below },
    )
  }, [open, anchor, alignTo])

  useEffect(() => {
    if (!open) return

    function outside(e: MouseEvent) {
      const t = e.target as Node
      if (!trigger.current?.contains(t) && !list.current?.contains(t)) setOpen(false)
    }
    function escape(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setOpen(false)
        trigger.current?.focus()
      }
    }
    /* Scrolling the page closes it, but scrolling the list itself does not: ever
       since the list can have a height cap, that scroll is its own.

       The `instanceof` is not redundant: this same handler serves `resize`, and
       there the `target` is `window`, which is not a node. Without the guard,
       `contains()` threw on every resize with a menu open. */
    const onScroll = (e: Event) => {
      if (e.target instanceof Node && list.current?.contains(e.target)) return
      setOpen(false)
    }

    document.addEventListener('mousedown', outside)
    document.addEventListener('keydown', escape)
    window.addEventListener('scroll', onScroll, true)
    window.addEventListener('resize', onScroll)
    return () => {
      document.removeEventListener('mousedown', outside)
      document.removeEventListener('keydown', escape)
      window.removeEventListener('scroll', onScroll, true)
      window.removeEventListener('resize', onScroll)
    }
  }, [open])

  /*
  The items are found, not declared. `children` is a render function, so the menu
  cannot clone them: it reads the list once it is on screen.
  */
  const allItems = () =>
    Array.from(list.current?.querySelectorAll<HTMLElement>('button, a[href]') ?? [])
  const reachable = () => allItems().filter((el) => !el.hasAttribute('disabled'))

  const focusAt = (els: HTMLElement[], i: number) => {
    els.forEach((el, n) => { el.tabIndex = n === i ? 0 : -1 })
    els[i]?.focus()
  }

  useEffect(() => {
    if (!open || box == null) return
    allItems().forEach((el) => { if (!el.hasAttribute('disabled')) el.setAttribute('role', 'menuitem') })
    const els = reachable()
    els.forEach((el, i) => { el.tabIndex = i === 0 ? 0 : -1 })
    els[0]?.focus()
  }, [open, box])

  const onListKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const els = reachable()
    if (els.length === 0) return
    const here = els.indexOf(document.activeElement as HTMLElement)
    switch (e.key) {
      case 'ArrowDown': e.preventDefault(); focusAt(els, here < 0 ? 0 : (here + 1) % els.length); break
      case 'ArrowUp':   e.preventDefault(); focusAt(els, here < 0 ? els.length - 1 : (here - 1 + els.length) % els.length); break
      case 'Home':      e.preventDefault(); focusAt(els, 0); break
      case 'End':       e.preventDefault(); focusAt(els, els.length - 1); break
      /* A menu is one tab stop, so leaving by Tab leaves the menu, not the item. */
      case 'Tab':       setOpen(false); break
    }
  }

  /* Opening with the keyboard lands on the first item, which is what the arrow
     asked for. */
  const onTriggerKeyDown = (e: ReactKeyboardEvent<HTMLElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      if (!open) { onOpen?.(); setOpen(true) }
    }
  }

  const toggleOpen = () => {
    if (!open) onOpen?.()
    setOpen((v) => !v)
  }

  return (
    <div className={asRow ? styles.menuWidth : styles.menu}>
      {asRow ? (
        <button
          ref={trigger}
          type="button"
          className={styles.row}
          data-initial={typeof text === 'string' ? text.trim().charAt(0).toUpperCase() || undefined : undefined}
          data-rail={rail || undefined}
          aria-haspopup="menu"
          aria-expanded={open}
          onClick={toggleOpen}
          onKeyDown={onTriggerKeyDown}
          {...(rail ? tip.events : {})}
        >
          {rail ? <span className={textStyles.sr}>{text}</span> : text}
          {!rail && <Icon name="chevronDown" size={12} />}
        </button>
      ) : (
        <Button
          ref={trigger}
          size={text == null ? 'sm' : size}
          className={quiet && text == null ? styles.quiet : undefined}
          icon={text == null}
          aria-haspopup="menu"
          aria-expanded={open}
          aria-label={label}
          onClick={toggleOpen}
          onKeyDown={onTriggerKeyDown}
          {...(compact ? tip.events : {})}
        >
          {text == null ? (
            <Icon name={icon} size={16} />
          ) : (
            <>
              {text}
              <Icon name="chevronDown" size={12} />
            </>
          )}
        </Button>
      )}
      {(compact || (asRow && rail)) && tip.bubble}
      {open && box && (
        <div
          className={styles.menuList}
          role="menu"
          aria-label={label}
          ref={list}
          style={box}
          /* Which way it opened, so the entrance slides from the trigger and not
             towards it (Menu.module.css, THE ENTRANCE). */
          data-side={box.bottom != null ? 'up' : 'down'}
          onKeyDown={onListKeyDown}
        >
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  )
}

/*
A separator between two groups of items. A call site writes one between every
pair of groups whether or not the groups end up with anything in them, because
which items a menu holds often depends on the row (a zone's type decides five of
its eleven). The stylesheet hides the separator that would come first, last or
right after another one, so a group that came out empty leaves no double line.
*/
export function Separator() {
  return <div className={styles.sep} role="separator" />
}

/*
An item with a leading icon, for the long menus (2026-11-05). Eleven entries in
the same grey, with nothing but the words to tell them apart, made the zone's
row menu a list you read from the top every time; an icon per verb and the
groups between separators let the eye land on the one it wants.

It is still a plain button, so everything above applies to it unchanged: the menu
finds it, gives it `role="menuitem"` when it is enabled and puts it in the arrow
order. The icon is decorative (`Icon` is `aria-hidden`), so the item's name is
its label, exactly the literal upstream writes.

`tone="danger"` is the `data-variant="danger"` the stylesheet already paints red.
There is no amber tone on purpose: `--warn` is the accent's amber, and in this
console amber means "this is the action", the opposite of "careful".
*/
export function MenuItem({
  icon,
  tone,
  children,
  ...rest
}: {
  icon: IconName
  tone?: 'danger'
  children: ReactNode
} & Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'type' | 'children'>) {
  return (
    <button type="button" className={styles.item} data-variant={tone} {...rest}>
      <Icon name={icon} size={16} />
      {children}
    </button>
  )
}

/*
An item that goes to another address of the console: a `MenuItem` that is a real
link (`ui/RouteLink`), so a modifier click opens it in another tab. The menu finds it
as it finds a button. `onClick` is where the caller closes the menu.
*/
export function MenuRouteItem({
  icon,
  to,
  search,
  onClick,
  children,
}: {
  icon: IconName
  to: Route
  search?: string
  onClick?: () => void
  children: ReactNode
}) {
  return (
    <RouteLink to={to} search={search} className={styles.item} onClick={onClick}>
      <Icon name={icon} size={16} />
      {children}
    </RouteLink>
  )
}
