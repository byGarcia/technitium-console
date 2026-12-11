import type { ListRow } from './config-model'

/*
One kind of list of a group as plain text, for `Edit lists as text` (for #51): one
URL per line, and a line that starts with `//` is the note of the URL under it, the
way the config itself carries it (`config-model.ts`, deviation 45).

Read back leniently, because what gets pasted is often a piece of the JSON: blank
lines are skipped, and a URL may keep the quotes and the trailing comma it had there.
Several `//` lines above one URL make one note, as several comments do in the config.
A note with no URL under it has nothing to belong to: it is counted, so the dialog can
say it will not be kept.
*/

export interface TextEntry {
  url: string
  note: string
}

export function listsToText(rows: ListRow[]): string {
  return rows
    .map((r) => {
      const note = r.note.trim()
      return note === '' ? r.url : `// ${note}\n${r.url}`
    })
    .join('\n')
}

/** A line as the URL it stands for: without the quotes and the comma a JSON line has. */
function bareUrl(line: string): string {
  let s = line.trim()
  if (s.endsWith(',')) s = s.slice(0, -1).trimEnd()
  if (s.length >= 2 && s.startsWith('"') && s.endsWith('"')) s = s.slice(1, -1).trim()
  return s
}

export function parseListsText(text: string): { entries: TextEntry[]; strayNotes: number } {
  const entries: TextEntry[] = []
  let pending: string[] = []
  for (const raw of text.split('\n')) {
    const line = raw.trim()
    if (line === '') continue
    if (line.startsWith('//')) {
      pending.push(line.slice(2).trim())
      continue
    }
    const url = bareUrl(line)
    if (url === '') continue
    entries.push({ url, note: pending.filter((n) => n !== '').join(' ') })
    pending = []
  }
  return { entries, strayNotes: pending.length }
}
