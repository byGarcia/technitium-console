/*
JSON with its comments blanked, for App Config's status line (deviation 17, for #45).

Every stock app that reads its `dnsApp.config` reads it skipping comments
(`JsonCommentHandling.Skip`: Apps/AdvancedBlockingApp/App.cs:47,
Apps/QueryLogsSqliteApp/App.cs:42 and the rest), so a config with `//` or a
slash-star block loads, and a line saying it is not valid JSON was a false alarm.

Each comment becomes spaces of the same length and keeps its line breaks, so the
line and column of the browser's reason still point at the text as typed. A slash
inside a string is not a comment, and one that is never closed is left alone for
`JSON.parse` to complain about.
*/
export function blankComments(text: string): { text: string; found: boolean } {
  let out = ''
  let found = false
  let pos = 0
  while (pos < text.length) {
    const c = text[pos]
    if (c === '"') {
      let end = pos + 1
      while (end < text.length && text[end] !== '"') end += text[end] === '\\' ? 2 : 1
      out += text.slice(pos, end + 1)
      pos = end + 1
    } else if (c === '/' && (text[pos + 1] === '/' || text[pos + 1] === '*')) {
      const line = text[pos + 1] === '/'
      const close = line ? text.slice(pos).search(/[\r\n]/) : text.indexOf('*/', pos + 2)
      if (!line && close === -1) return { text: out + text.slice(pos), found }
      const end = line ? (close === -1 ? text.length : pos + close) : close + 2
      out += text.slice(pos, end).replace(/[^\r\n]/g, ' ')
      found = true
      pos = end
    } else {
      out += c
      pos++
    }
  }
  return { text: out, found }
}
