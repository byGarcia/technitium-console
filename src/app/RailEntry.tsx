import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import styles from './RailEntry.module.css'

/*
One entry of the collapsed sidebar (issue #53, CONVENTIONS.md deviation 61).

Collapsed, an entry is its icon, and the icon alone is not a name. So pointing at an
entry, or tabbing to it, shows what the expanded sidebar would have written there,
beside the rail:

  · a plain entry shows its label, in the console's tooltip voice. The label is
    the link's own accessible name (it is still in the link, only clipped), so the
    bubble is drawn for the eye and hidden from assistive technology;
  · an entry whose section unfolds (Blocking, DHCP, Administration) shows a small
    panel with the section's name and its sub-sections as links. Expanded, those
    links unfold under the open section; collapsed there is no room, and since
    those screens have no tabs of their own the panel is the only way to reach
    them in one step. They are the same links, with the same `aria-current`.

The panel follows the rules of the tooltip it extends (`ui/Tooltip.tsx`): pointer
and keyboard focus are two causes and it stays while either holds; Escape, pressed
anywhere, shuts it; it is `position: fixed`, measured from the entry, and measured
again when the rail's list scrolls or the window resizes. Unlike
the tooltip it can be entered: it is a child of the entry in the document, so Tab
walks from the entry into its links and out to the next entry, and the pointer
crosses into it over a transparent bridge that starts at the entry's edge.
Leaving with the pointer waits a moment, so a pointer cutting the corner on its
way to a link does not lose the panel.
*/
export function RailEntry({
  on,
  label,
  panel,
  children,
}: {
  /** Collapsed: without it the entry is drawn as it always was, and nothing floats. */
  on: boolean
  /** The label shown beside a plain entry, or the panel's heading. */
  label: ReactNode
  /** The sub-sections' links, for an entry whose section unfolds. */
  panel?: ReactNode
  children: ReactNode
}) {
  const wrap = useRef<HTMLDivElement>(null)
  const float = useRef<HTMLDivElement>(null)
  const [hovered, setHovered] = useState(false)
  const [focused, setFocused] = useState(false)
  /* Escape shuts it until the pointer or the focus leaves and comes back. */
  const [shut, setShut] = useState(false)
  const leaving = useRef<number | undefined>(undefined)
  const pressed = useRef(false)
  /* Expanding, or narrowing into the drawer, forgets all of it: the entry may lose its
     focus there without a blur reaching this wrapper, and an Escape from before must
     not keep the panel shut when the rail comes back. */
  const [wasOn, setWasOn] = useState(on)
  if (on !== wasOn) {
    setWasOn(on)
    setHovered(false)
    setFocused(false)
    setShut(false)
  }
  const open = on && !shut && (hovered || focused)
  const [box, setBox] = useState<{ top: number; left: number } | null>(null)
  /* Bumped when the entry may have moved under it: the rail's list scrolled (Tab
     scrolls it to an entry below the fold, and closing then would skip the panel's
     links), or the window changed size. The page's own scroll moves nothing here. */
  const [moved, setMoved] = useState(0)

  useLayoutEffect(() => {
    if (!open || !wrap.current || !float.current) {
      setBox(null)
      return
    }
    const entry = (wrap.current.firstElementChild ?? wrap.current).getBoundingClientRect()
    const own = float.current.getBoundingClientRect()
    const MARGIN = 8
    /* A label is centred on its entry; a panel centres its heading on the entry's line,
       so the name reads as the continuation of the icon it belongs to. */
    const heading = float.current.querySelector<HTMLElement>('[data-heading]')
    const middle = heading != null ? heading.offsetTop + heading.offsetHeight / 2 : own.height / 2
    let top = entry.top + entry.height / 2 - middle
    top = Math.max(MARGIN, Math.min(top, window.innerHeight - own.height - MARGIN))
    setBox({ top, left: entry.right })
  }, [open, panel, moved])

  useEffect(() => {
    if (!open) return
    const again = () => setMoved((n) => n + 1)
    const scrolled = (e: Event) => {
      if (e.target instanceof Node && e.target.contains(wrap.current)) again()
    }
    /* Escape from anywhere, as the tooltip has it: a label the pointer opened while the
       focus is in the page shuts too. The focus goes back to the entry only if it was
       inside the panel. */
    const escape = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      setShut(true)
      const entry = wrap.current?.firstElementChild as HTMLElement | null
      if (entry != null && wrap.current?.contains(document.activeElement) && document.activeElement !== entry) entry.focus()
    }
    window.addEventListener('scroll', scrolled, true)
    window.addEventListener('resize', again)
    document.addEventListener('keydown', escape)
    return () => {
      window.removeEventListener('scroll', scrolled, true)
      window.removeEventListener('resize', again)
      document.removeEventListener('keydown', escape)
    }
  }, [open])

  useEffect(() => () => window.clearTimeout(leaving.current), [])

  if (!on) return <div>{children}</div>

  return (
    <div
      ref={wrap}
      onMouseEnter={() => {
        window.clearTimeout(leaving.current)
        setHovered(true)
      }}
      onMouseLeave={() => {
        window.clearTimeout(leaving.current)
        leaving.current = window.setTimeout(() => {
          setHovered(false)
          setShut(false)
        }, 140)
      }}
      /* The keyboard's focus only: a click focuses the link too, and the label or panel
         would then stay over the page after the pointer has left. A press inside the
         entry marks the focus that follows it as the pointer's. */
      onMouseDown={() => {
        /* The focus a press gives comes in the same task; past it, the mark is spent. */
        pressed.current = true
        window.setTimeout(() => {
          pressed.current = false
        }, 0)
      }}
      onFocus={() => {
        if (pressed.current) pressed.current = false
        else setFocused(true)
      }}
      onBlur={(e) => {
        if (wrap.current?.contains(e.relatedTarget as Node | null)) return
        setFocused(false)
        setShut(false)
      }}
    >
      {children}
      {open && (
        <div
          ref={float}
          className={styles.float}
          data-kind={panel == null ? 'label' : 'panel'}
          style={box ?? { top: 0, left: 0, visibility: 'hidden' }}
        >
          {panel == null ? (
            <span className={styles.label} aria-hidden="true">{label}</span>
          ) : (
            <div className={styles.panel}>
              <span className={styles.heading} data-heading aria-hidden="true">{label}</span>
              {panel}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
