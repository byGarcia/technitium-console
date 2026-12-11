import { describe, expect, it } from 'vitest'
import { parseListsText } from './lists-text'

/* For #51: what is pasted into `Edit lists as text` is often a piece of the JSON config. */
describe('parseListsText', () => {
  it('takes the // lines above a URL as its note, and skips blank lines', () => {
    const text = '// blocklist comment 1\nhttps://a.example/1.txt\n\n// first\n//   second\nhttps://a.example/2.txt\nhttps://a.example/3.txt'
    expect(parseListsText(text)).toEqual({
      entries: [
        { url: 'https://a.example/1.txt', note: 'blocklist comment 1' },
        { url: 'https://a.example/2.txt', note: 'first second' },
        { url: 'https://a.example/3.txt', note: '' },
      ],
      strayNotes: 0,
    })
  })

  it('reads a line pasted from the JSON without its quotes and comma', () => {
    const text = '  "https://a.example/1.txt",\nhttps://a.example/2.txt,\n"https://a.example/3.txt"'
    expect(parseListsText(text).entries.map((e) => e.url)).toEqual(['https://a.example/1.txt', 'https://a.example/2.txt', 'https://a.example/3.txt'])
  })

  it('counts the notes left with no URL under them', () => {
    expect(parseListsText('https://a.example/1.txt\n// orphan\n// another').strayNotes).toBe(2)
  })
})
