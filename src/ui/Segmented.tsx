import styles from './Segmented.module.css'

/*
Pick one of a handful of values, with all of them in view. See the styles module
for why it exists.

`asTabs` changes the semantics, not the look: a tab group governs a panel and
is announced with `role="tab"` and `aria-selected`; a group of options (the
Dashboard's period) are state buttons and are announced with `aria-pressed`. They
look alike and are not the same thing, so the caller decides.

`compact` is the smaller strip that sits on a title's line (the period of the
Dashboard, Clients and Blocking › Overview, at the line's far right) instead of on a
line of its own.

`flat` draws a tab group as a row of words over a rule, the chosen one underlined,
the way `SubTabs` draws a section's screens: the zone options dialog, whose five
tabs are the dialog's sections and not a value picked from a few. Only the look
changes; the semantics are still `asTabs`'s.

`live` names the option whose figures refresh by themselves (the Dashboard's and
Blocking's Last Hour, every minute). While it is the chosen one it carries a
beating dot: the screen is live, and nothing else on it says so. Drawn, not text.

`disabled` turns every option off at once, as a mode of the screen can (Query
Logs' quick ranges while Live Update is on).
*/
export function Segmented<T extends string>({
  options,
  active,
  onChoose,
  label,
  asTabs = false,
  compact = false,
  flat = false,
  live,
  disabled = false,
}: {
  options: { id: T; label: string }[]
  active: T
  onChoose: (id: T) => void
  /** The group's name, for whoever does not see the screen. */
  label: string
  asTabs?: boolean
  compact?: boolean
  flat?: boolean
  live?: T
  disabled?: boolean
}) {
  return (
    <div
      className={`${styles.secs}${compact ? ` ${styles.compact}` : ''}${flat ? ` ${styles.flat}` : ''}`}
      role={asTabs ? 'tablist' : 'group'}
      aria-label={label}
    >
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          className={`${styles.option}${live != null && o.id === live && o.id === active ? ` ${styles.live}` : ''}`}
          role={asTabs ? 'tab' : undefined}
          aria-selected={asTabs ? o.id === active : undefined}
          aria-pressed={asTabs ? undefined : o.id === active}
          disabled={disabled || undefined}
          onClick={() => onChoose(o.id)}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}
