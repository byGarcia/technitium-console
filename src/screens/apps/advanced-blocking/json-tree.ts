/*
  A JSON document as a tree that remembers how it was written.

  The Advanced Blocking editor must never change what it was not asked to change,
  and `JSON.parse` loses too much for that: it moves numeric keys to the front,
  rounds big integers, merges repeated keys and forgets every escape. So the editor
  reads the document with this parser and patches the tree: key order, the lexeme
  of each number and the spelling of each string stay as they came.

  It reads strict RFC 8259 with two differences that are the server's:
  `JsonDocument.Parse` stops at 64 levels of nesting (`JsonDocumentOptions.MaxDepth`
  left at its default, App.cs:47 and :355), and it skips comments
  (`JsonCommentHandling.Skip`, App.cs:47): `//` to the end of its line and a closed
  slash-star block, wherever whitespace may stand.

  The comments are kept, each with what it stands by (for #45): the lines above an
  array item or an object member are its `lead`, what follows it on its own line is
  its `trail`, and what is left before a closing bracket is the container's `tail`.
  Around the whole document they are the root's `lead` and `trail`. A member's
  comments are on its entry and an item's on its node, so replacing a member's value
  keeps them. One place has nothing to hang a comment from, between a key and its
  value, and that one is refused with a code of its own, as a trailing comma is.

  Every word here is ours: the `detail` texts are drawn inside a refusal message.
*/

/** Comments as they were written: `// ...` without its line break, or a whole block. */
export interface Around {
  lead?: string[]
  trail?: string[]
}

export type JsonEntry = Around & { key: string; rawKey: string; value: JsonNode }

export type JsonNode = Around &
  (
    | { t: 'obj'; entries: JsonEntry[]; tail?: string[] }
    | { t: 'arr'; items: JsonNode[]; tail?: string[] }
    | { t: 'str'; value: string; raw: string }
    | { t: 'num'; raw: string }
    | { t: 'bool'; value: boolean }
    | { t: 'null' }
  )

export type ParseResult =
  | { ok: true; root: JsonNode }
  | { ok: false; code: 'syntax' | 'comment' | 'trailing-comma' | 'duplicate-key'; line: number; detail: string }

type FailCode = Extract<ParseResult, { ok: false }>['code']

const MAX_DEPTH = 64
const NUMBER = /-?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?/y
const SIMPLE_ESCAPES: Record<string, string> = {
  '"': '"', '\\': '\\', '/': '/', b: '\b', f: '\f', n: '\n', r: '\r', t: '\t',
}

class Refused extends Error {
  readonly code: FailCode
  readonly at: number
  constructor(code: FailCode, at: number, detail: string) {
    super(detail)
    this.code = code
    this.at = at
  }
}

/** A comment between two tokens. `fresh`: a line break came before it. */
interface Found {
  text: string
  at: number
  fresh: boolean
}

/** The comments still on the line of what they follow, and the ones below it. */
function split(found: Found[]): [string[], string[]] {
  const i = found.findIndex((c) => c.fresh)
  const texts = found.map((c) => c.text)
  return i === -1 ? [texts, []] : [texts.slice(0, i), texts.slice(i)]
}

/** The same node or entry with these comments, and no empty list left on it. */
export function withComments<T extends Around>(target: T, lead: string[] | undefined, trail: string[] | undefined): T {
  const { lead: _lead, trail: _trail, ...bare } = target
  return {
    ...bare,
    ...(lead !== undefined && lead.length > 0 ? { lead } : {}),
    ...(trail !== undefined && trail.length > 0 ? { trail } : {}),
  } as T
}

function withTail(node: Extract<JsonNode, { t: 'obj' | 'arr' }>, tail: string[]): JsonNode {
  return tail.length > 0 ? { ...node, tail } : node
}

/** What a comment says, without its marks: one line of text. */
export function commentText(comment: string): string {
  const inner = comment.startsWith('//') ? comment.slice(2) : comment.slice(2, -2)
  return inner
    .split(/\r?\n/)
    .map((line) => line.trim().replace(/^\*+\s?/, '').trim())
    .filter((line) => line !== '')
    .join(' ')
}

export function parseJson(text: string): ParseResult {
  let pos = 0

  const syntax = (detail: string, at = pos) => new Refused('syntax', at, detail)

  /* Whitespace is the four characters RFC 8259 names. A U+FEFF at the start is not
     one of them, so a BOM falls out as a syntax error, as in the server's reader. A
     slash that opens no comment is left where it is, for whoever expected a token. */
  function trivia(): Found[] {
    const found: Found[] = []
    let fresh = false
    for (;;) {
      const c = text.charCodeAt(pos)
      if (c === 0x0a) {
        fresh = true
        pos++
      } else if (c === 0x20 || c === 0x09 || c === 0x0d) {
        pos++
      } else if (c === 0x2f && text[pos + 1] === '/') {
        let end = pos + 2
        while (end < text.length && text[end] !== '\n' && text[end] !== '\r') end++
        found.push({ text: text.slice(pos, end), at: pos, fresh })
        fresh = false
        pos = end
      } else if (c === 0x2f && text[pos + 1] === '*') {
        const close = text.indexOf('*/', pos + 2)
        if (close === -1) throw syntax('a comment is not closed')
        found.push({ text: text.slice(pos, close + 2), at: pos, fresh })
        fresh = false
        pos = close + 2
      } else {
        return found
      }
    }
  }

  function noComment(found: Found[]): void {
    if (found.length > 0) throw new Refused('comment', found[0].at, 'it has a comment between a key and its value')
  }

  function readString(): { value: string; raw: string } {
    const start = pos
    pos++ // the opening quote
    let value = ''
    let run = pos
    for (;;) {
      if (pos >= text.length) throw syntax('a string is not closed', start)
      const c = text.charCodeAt(pos)
      if (c === 0x22) {
        value += text.slice(run, pos)
        pos++
        return { value, raw: text.slice(start, pos) }
      }
      if (c < 0x20) throw syntax('a string holds a raw control character')
      if (c !== 0x5c) {
        pos++
        continue
      }
      value += text.slice(run, pos)
      const e = text[pos + 1]
      if (e === 'u') {
        const hex = text.slice(pos + 2, pos + 6)
        if (!/^[0-9a-fA-F]{4}$/.test(hex)) throw syntax('a string has a bad \\u escape')
        value += String.fromCharCode(parseInt(hex, 16))
        pos += 6
      } else if (e !== undefined && e in SIMPLE_ESCAPES) {
        value += SIMPLE_ESCAPES[e]
        pos += 2
      } else {
        throw syntax('a string has a bad escape')
      }
      run = pos
    }
  }

  /** From the first character of the value: whoever calls has read what precedes it. */
  function readValue(depth: number): JsonNode {
    const c = text[pos]
    if (c === '{' || c === '[') {
      if (depth === MAX_DEPTH) throw syntax(`it is nested deeper than ${MAX_DEPTH} levels`)
      return c === '{' ? readObject(depth + 1) : readArray(depth + 1)
    }
    if (c === '"') return { t: 'str', ...readString() }
    if (text.startsWith('true', pos)) {
      pos += 4
      return { t: 'bool', value: true }
    }
    if (text.startsWith('false', pos)) {
      pos += 5
      return { t: 'bool', value: false }
    }
    if (text.startsWith('null', pos)) {
      pos += 4
      return { t: 'null' }
    }
    NUMBER.lastIndex = pos
    const m = NUMBER.exec(text)
    if (m === null) throw syntax(pos >= text.length ? 'it ends too early' : `unexpected ${JSON.stringify(c)}`)
    pos += m[0].length
    return { t: 'num', raw: m[0] }
  }

  /**
   * What follows a member or an item, up to the next one or the closing bracket.
   * It gives back the comments that stay with it, and the ones for whatever comes
   * next: the lead of the next one, or the tail of a container that ends here.
   */
  function afterMember(close: string, what: string): { trail: string[]; next: string[]; closed: boolean } {
    const after = trivia()
    if (text[pos] === close) {
      pos++
      const [trail, next] = split(after)
      return { trail, next, closed: true }
    }
    if (text[pos] !== ',') throw syntax(`a comma or a closing ${what} was expected`)
    const comma = pos
    pos++
    const [same, next] = split(trivia())
    if (text[pos] === close) throw new Refused('trailing-comma', comma, 'it has a trailing comma')
    return { trail: [...after.map((c) => c.text), ...same], next, closed: false }
  }

  function readObject(depth: number): JsonNode {
    pos++ // the opening brace
    const entries: JsonEntry[] = []
    const seen = new Set<string>()
    let lead = trivia().map((c) => c.text)
    if (text[pos] === '}') {
      pos++
      return withTail({ t: 'obj', entries }, lead)
    }
    for (;;) {
      if (text[pos] !== '"') throw syntax('a property name was expected')
      const at = pos
      const { value: key, raw: rawKey } = readString()
      if (seen.has(key)) throw new Refused('duplicate-key', at, `the key ${rawKey} is repeated`)
      seen.add(key)
      noComment(trivia())
      if (text[pos] !== ':') throw syntax('a colon was expected')
      pos++
      noComment(trivia())
      const value = readValue(depth)
      const { trail, next, closed } = afterMember('}', 'brace')
      const entry: JsonEntry = { key, rawKey, value }
      entries.push(withComments(entry, lead, trail))
      if (closed) return withTail({ t: 'obj', entries }, next)
      lead = next
    }
  }

  function readArray(depth: number): JsonNode {
    pos++ // the opening bracket
    const items: JsonNode[] = []
    let lead = trivia().map((c) => c.text)
    if (text[pos] === ']') {
      pos++
      return withTail({ t: 'arr', items }, lead)
    }
    for (;;) {
      const item = readValue(depth)
      const { trail, next, closed } = afterMember(']', 'bracket')
      items.push(withComments(item, lead, trail))
      if (closed) return withTail({ t: 'arr', items }, next)
      lead = next
    }
  }

  try {
    const lead = trivia().map((c) => c.text)
    const root = readValue(0)
    const trail = trivia().map((c) => c.text)
    if (pos < text.length) throw syntax('something follows the end of the document')
    return { ok: true, root: withComments(root, lead, trail) }
  } catch (e) {
    if (!(e instanceof Refused)) throw e
    let line = 1
    for (let i = text.indexOf('\n'); i !== -1 && i < e.at; i = text.indexOf('\n', i + 1)) line++
    return { ok: false, code: e.code, line, detail: e.message }
  }
}

/**
 * Two spaces, `\n`, every lexeme as it was read and every key where it was. A
 * comment goes back beside what it stood by: above it, or after it on its line.
 * Around the document each one takes a line of its own.
 */
export function stringifyJson(root: JsonNode): string {
  const lead = (root.lead ?? []).map((c) => `${c}\n`).join('')
  const trail = (root.trail ?? []).map((c) => `\n${c}`).join('')
  return lead + write(root, '') + trail
}

/** One member or item on its line, with its comments. `//` runs to the end of its
    line, so whatever follows one starts a new line. */
function member(text: string, around: Around, inner: string, last: boolean, lines: string[]): void {
  for (const c of around.lead ?? []) lines.push(inner + c)
  const trail = around.trail ?? []
  const after = trail.map((c, i) => (i > 0 && trail[i - 1].startsWith('//') ? `\n${inner}` : ' ') + c).join('')
  lines.push(inner + text + (last ? '' : ',') + after)
}

function write(n: JsonNode, indent: string): string {
  switch (n.t) {
    case 'str':
    case 'num':
      return n.raw
    case 'bool':
      return n.value ? 'true' : 'false'
    case 'null':
      return 'null'
    case 'arr': {
      const tail = n.tail ?? []
      if (n.items.length === 0 && tail.length === 0) return '[]'
      const inner = indent + '  '
      const lines: string[] = []
      n.items.forEach((v, i) => member(write(v, inner), v, inner, i === n.items.length - 1, lines))
      for (const c of tail) lines.push(inner + c)
      return `[\n${lines.join('\n')}\n${indent}]`
    }
    case 'obj': {
      const tail = n.tail ?? []
      if (n.entries.length === 0 && tail.length === 0) return '{}'
      const inner = indent + '  '
      const lines: string[] = []
      n.entries.forEach((e, i) => member(`${e.rawKey}: ${write(e.value, inner)}`, e, inner, i === n.entries.length - 1, lines))
      for (const c of tail) lines.push(inner + c)
      return `{\n${lines.join('\n')}\n${indent}}`
    }
  }
}
