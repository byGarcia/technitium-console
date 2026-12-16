import { useEffect, useRef, useState, type ReactNode } from 'react'
import { checkForUpdate, type UpdateInfo } from '../api/user'
import { checkConsoleUpdate, newerConsole } from './console-update'
import { Dialog } from '../ui/Dialog'
import { External } from '../ui/External'
import { Alert } from '../ui/Alert'
import { DomainName } from '../ui/DomainName'
import { Button } from '../ui/Button'
import { copyText } from '../lib/copy-text'
import styles from './Versions.module.css'
import text from '../ui/text.module.css'

/*
What is running, and whether there is anything newer.

Two facts that used to be scattered: the server's version lived only on the
About screen, this console's version lived nowhere at all, and the update notice
(which upstream shows from EVERY screen: `index.html:141`, in the panel heading,
outside the tab panes) was not shown anywhere. The check existed in
`api/user.ts` and the only thing it drove was one line inside About.

Putting the mark on the version it concerns is not decoration: the DNS server
and this console update separately and by different means, so a notice floating
on its own could not say which of the two it meant.

Nothing here decides anything the server has not already decided. Every field is
shown, or hidden when the server sends it null, exactly as `main.js` does. And
the silencing preference is not re-read: `checkForUpdate` refuses to call the
endpoint while it is on, which is upstream's behaviour and not this component's
decision.
*/
/** The two marks, for a caller that draws the versions itself (the sidebar). */
export interface VersionMarks {
  /** `Update`, beside the DNS server's version, or nothing. */
  serverMark: ReactNode
  /** `Update`, beside this console's version, or nothing. */
  consoleMark: ReactNode
}

export function Versions({ token, serverVersion, domain, markHidden = false, canCheckConsole = false, compact = false, children }: {
  token: string
  /* The collapsed sidebar (#53): each mark is its dot alone, the word kept hidden. */
  compact?: boolean
  /**
   * Since 2026-11-06 the sidebar draws the versions where they belong: this
   * console's beside its name at the top, the server's under the account at the
   * foot. It gets the marks here and the dialogs stay with the checks. Without it,
   * the block of both versions as before.
   */
  children?: (marks: VersionMarks) => ReactNode
  serverVersion?: string
  domain?: string
  /* The session may use DNS Client, which the console's own check goes through
     (`console-update.ts`). Without it the server would only log a denial. */
  canCheckConsole?: boolean
  /*
  The chrome silenced the notice in THIS session, so the mark goes.

  Upstream hides its link the moment you disable the notification
  (`main.js:722`) and never shows it again, not even on re-enabling: you get it
  back by logging in again. Replicated as it stands.
  */
  markHidden?: boolean
}) {
  const [info, setInfo] = useState<UpdateInfo | null>(null)
  const [open, setOpen] = useState(false)
  const [consoleLatest, setConsoleLatest] = useState<string | null>(null)
  const [consoleOpen, setConsoleOpen] = useState(false)
  /* The server's *Check for update* switch and a silenced notice (with which
     `checkForUpdate` answers `skipped`) turn both notices off. There is no
     setting of the console's own. */
  const [consoleCheckOn, setConsoleCheckOn] = useState(false)

  /* Once per session token, as before: each call is a line in the server's log,
     so it does not depend on anything that arrives after the first render. */
  useEffect(() => {
    let alive = true
    void (async () => {
      const r = await checkForUpdate(token)
      if (!alive || r.kind !== 'ok') return
      const d = r.data as { response?: UpdateInfo }
      if (d.response?.updateAvailable) setInfo(d.response)
      setConsoleCheckOn(d.response?.dnsServerEnableCheckForUpdate === true)
    })()
    return () => {
      alive = false
    }
  }, [token])

  /* Runs again when the server's version arrives, which costs nothing: the
     check keeps its answer for a day (`console-update.ts`). */
  useEffect(() => {
    if (!consoleCheckOn || !canCheckConsole) return
    let alive = true
    void (async () => {
      const release = await checkConsoleUpdate(token)
      if (alive) setConsoleLatest(newerConsole(release, __CONSOLE_VERSION__, serverVersion))
    })()
    return () => {
      alive = false
    }
  }, [token, consoleCheckOn, canCheckConsole, serverVersion])

  /* main.js: when the feed sends no title, upstream writes this one itself. */
  const title = info?.updateTitle ?? 'New Update Available!'
  const markClass = children == null ? styles.mark : compact ? styles.pin : styles.chip
  const word = compact ? <span className={text.sr}>Update</span> : 'Update'
  const serverMark = info && !markHidden && (
    <button
      type="button"
      className={markClass}
      onClick={() => setOpen(true)}
      title={title}
      aria-label="DNS Server update available"
    >
      <span className={styles.dot} aria-hidden="true" />
      {word}
    </button>
  )
  const consoleMark = consoleLatest && !markHidden && (
    <button
      type="button"
      className={markClass}
      onClick={() => setConsoleOpen(true)}
      title={CONSOLE_TITLE}
      aria-label="Web Console update available"
    >
      <span className={styles.dot} aria-hidden="true" />
      {word}
    </button>
  )

  return (
    <>
      {children != null ? children({ serverMark: serverMark || null, consoleMark: consoleMark || null }) : (
      <div className={styles.block}>
        {domain && <div className={styles.host}><DomainName name={domain} /></div>}

        <div className={styles.row}>
          <span className={styles.name}>DNS Server</span>
          {/* The mark goes BEFORE the number so that the two version numbers
              keep their right edges aligned in one column, which is the whole
              reason for reading them stacked. */}
          <span className={styles.ver}>
            {serverMark}
            <span className={styles.num}>{serverVersion ?? '—'}</span>
          </span>
        </div>

        {/*
        This console's version, injected at build time from package.json.

        The browser cannot ask GitHub for a newer one: the server's CSP is
        `default-src 'self'` with no `connect-src`. So the server asks instead,
        through DNS Client, the project's DNS-over-HTTPS endpoint
        (`console-update.ts`, `update-check/`), at most once a day.
        */}
        <div className={styles.row}>
          <span className={styles.name}>Web Console</span>
          <span className={styles.ver}>
            {consoleMark}
            <span className={styles.num}>{__CONSOLE_VERSION__}</span>
          </span>
        </div>
      </div>
      )}

      {info && (
        <Dialog open={open} onOpenChange={setOpen} title={title} size="compact">
          {/*
          The two numbers keep the arrow, and get back the two names upstream
          writes beside them: `Current Version:` and `Update Version:`.

          Found checking About against upstream, 2026-09-04: the arrow says which
          is which to the eye and to nobody else. Read aloud it was "15.4 → 16.0", two numbers
          with no way to tell the one you are running from the one you are being
          offered, and this is the dialog whose whole job is that distinction.
          The names go hidden rather than drawn so the comparison keeps the shape
          the chrome design decided.
          */}
          {info.currentVersion && info.updateVersion && (
            <div className={styles.jump}>
              <span className={styles.from}>
                <span className={text.sr}>Current Version: </span>
                {info.currentVersion}
              </span>
              <span className={styles.arrow} aria-hidden="true">→</span>
              <span className={styles.to}>
                <span className={text.sr}>Update Version: </span>
                {info.updateVersion}
              </span>
            </div>
          )}

          {info.updateMessage && <p className={styles.message}>{info.updateMessage}</p>}

          {/* Upstream hides each of the three on its own when it comes null. */}
          <div className={styles.links}>
            {info.downloadLink && <External href={info.downloadLink}>Download Now!</External>}
            {info.instructionsLink && <External href={info.instructionsLink}>Update Instructions</External>}
            {/* `Read Change Logs`, which is what upstream calls it. It said
                `Change Log`: a literal reworded, caught checking About against upstream. */}
            {info.changeLogLink && <External href={info.changeLogLink}>Read Change Logs</External>}
          </div>

          {/*
          Upstream's two `Note!`, and they were nowhere in this console.

          They are not decoration: one tells you to back up before updating and
          the other that the page has to be reloaded by hand afterwards, which is
          the difference between an update that goes well and one that leaves you
          looking at a console that is no longer the one running.
          */}
          <div className={styles.notes}>
            <Alert type="info" title="Note!">
              It is highly recommended to Backup Settings before installing the update.
            </Alert>
            <Alert type="info" title="Note!">
              You will have to refresh this web page manually after updating the DNS Server so that
              new UI changes are loaded.
            </Alert>
          </div>
        </Dialog>
      )}

      {/*
      OURS: the console's own notice. Same shape as the server's above; what to
      run is copied from the README, which is where the two commands live.
      */}
      {consoleLatest && (
        <Dialog open={consoleOpen} onOpenChange={setConsoleOpen} title={CONSOLE_TITLE} size="compact">
          <div className={styles.jump}>
            <span className={styles.from}>
              <span className={text.sr}>Current Version: </span>
              {__CONSOLE_VERSION__}
            </span>
            <span className={styles.arrow} aria-hidden="true">→</span>
            <span className={styles.to}>
              <span className={text.sr}>Update Version: </span>
              {consoleLatest}
            </span>
          </div>

          <p className={styles.message}>To update, run the installer again:</p>
          <Command text={INSTALL_COMMAND} label="Copy the installer command" />
          <p className={styles.message}>On Docker:</p>
          <Command text={DOCKER_COMMAND} label="Copy the Docker command" />

          <div className={styles.links}>
            <External href={`https://github.com/byGarcia/technitium-console/releases/tag/v${consoleLatest}`}>
              Release Notes
            </External>
          </div>

          <div className={styles.notes}>
            <Alert type="info" title="Note!">
              You will have to refresh this web page manually after updating so that the new console is loaded.
            </Alert>
          </div>
        </Dialog>
      )}
    </>
  )
}

const CONSOLE_TITLE = 'New Web Console Version Available!'
const INSTALL_COMMAND =
  'curl -sSL https://raw.githubusercontent.com/byGarcia/technitium-console/main/install.sh | sudo sh'
const DOCKER_COMMAND = 'docker compose pull technitium-console && docker compose up -d technitium-console'

/*
OURS: a command with its Copy button. The console cannot run it (it is a web page
and the server offers no call that replaces its files), so the shortest way is
one click to copy and a paste on the server. The button says "Copied" for two
seconds; if the browser refuses, the line stays selectable as before.
*/
function Command({ text: command, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false)
  // Inside the dialog, so its focus trap leaves the copy's selection alone.
  const row = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!copied) return
    const t = window.setTimeout(() => setCopied(false), 2000)
    return () => window.clearTimeout(t)
  }, [copied])

  return (
    <div className={styles.commandRow} ref={row}>
      <code className={styles.command}>{command}</code>
      <Button size="sm" aria-label={label} onClick={() => void copyText(command, row.current ?? undefined).then(setCopied)}>
        {copied ? 'Copied' : 'Copy'}
      </Button>
    </div>
  )
}
