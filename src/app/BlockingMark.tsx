import type { BlockingMark as Mark } from '../screens/blocking/blocking-state'
import text from '../ui/text.module.css'
import styles from './BlockingMark.module.css'

/*
The sidebar's mark on Blocking: whether blocking is disabled or paused, from
anywhere in the console. OURS; what it says and when it reads are in
`screens/blocking/blocking-state.ts`. The only count or state the sidebar carries.

The link's accessible name gains the sentence (`Blocking, paused until 14:30`)
through hidden text, so the link keeps a name made of its own content; the short
word is drawn and hidden from assistive technology, which already has the
sentence. The Shell puts the same sentence in the link's `title`.
*/

/*
In the collapsed sidebar (#53) the word has no room: the mark is a dot on the icon's
corner, in the same tone, and the word goes to the panel the entry opens. The dot is
drawn only; the sentence still goes after the label (`BlockingWords`), since the icon
comes before it and the name must read `Blocking, paused until 14:30`.
*/
export function BlockingMark({ mark, dot = false }: { mark: Mark | null; dot?: boolean }) {
  if (mark == null) return null
  if (dot) return <span className={styles.dot} data-tone={mark.tone} aria-hidden="true" />
  return (
    <>
      <BlockingWords mark={mark} />
      <span className={styles.mark} data-tone={mark.tone} aria-hidden="true">
        {mark.text}
      </span>
    </>
  )
}

/** The mark's sentence for assistive technology, after the entry's label. */
export function BlockingWords({ mark }: { mark: Mark | null }) {
  if (mark == null) return null
  return <span className={text.sr}>{mark.label.replace(/^Blocking/, '')}</span>
}
