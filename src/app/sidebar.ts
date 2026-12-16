/*
Whether the sidebar is collapsed to its rail (issue #53, CONVENTIONS.md deviation 61).

A preference of this browser, as the theme is: kept in `localStorage`, never sent to
the server, and the same on every screen. Upstream has no sidebar to collapse, so the
key is OURS and nothing of upstream's reads it.

Storage can be missing or refuse (a private window, a locked-down browser): then the
sidebar is simply open and the choice lasts until the page is reloaded.
*/
export const SIDEBAR_KEY = 'sidebarCollapsed'

export function readSidebarCollapsed(): boolean {
  try {
    return localStorage.getItem(SIDEBAR_KEY) === 'true'
  } catch {
    return false
  }
}

export function writeSidebarCollapsed(collapsed: boolean): void {
  try {
    if (collapsed) localStorage.setItem(SIDEBAR_KEY, 'true')
    else localStorage.removeItem(SIDEBAR_KEY)
  } catch {
    /* Kept for this page only. */
  }
}
