/*
What a screen was left on, kept while the console stays open.

Upstream's console is one page whose tabs are hidden, never destroyed: leaving the
Dashboard and coming back finds its period radio as it was left, and the two dates
of Custom (`main.js:268`, `:631-646`). Here a section is unmounted when another is
opened, so what upstream keeps for free has to be kept on purpose.

It is memory of the page and nothing else, on purpose: a reload starts again, as
upstream's does. What must outlive a reload has its own `localStorage` key, as the
Dashboard's node has.
*/
const kept = new Map<string, unknown>()

export function recall<T>(key: string): T | undefined {
  return kept.get(key) as T | undefined
}

export function keep(key: string, value: unknown): void {
  kept.set(key, value)
}

/** Forgets it all: a session ends or starts (`session/SessionProvider.tsx`), and
 *  each test starts as a console just loaded. */
export function forgetAll(): void {
  kept.clear()
}
