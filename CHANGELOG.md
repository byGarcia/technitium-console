# Changelog

What changed in each release, newest first. Every release is also on the
[Releases page](https://github.com/byGarcia/technitium-console/releases), with the files the
installer downloads.

## Which version for which server

A console release is built and checked against one Technitium DNS Server release: every action it
sends, every text it shows and every control it offers, compared with that server's own console.
**Update the console together with the server.** The oldest server each release is made for is
also `technitiumServerMinimum` in its `package.json`, which is what the update notice reads.

| Console | Technitium DNS Server | Notes |
|---|---|---|
| **1.4.x** | **15.5.x, 15.6.x** (1.4.0 to 1.4.8 checked against 15.6.2) | Current. A Clients page with actions, every cluster node side by side, a command palette, response times on the Dashboard, and every screen redrawn. |
| 1.3.x | 15.5.x, 15.6.x | Superseded by 1.4.x on the same server. Every screen redesigned for the phone, a Dashboard that compares periods, Cache in one panel. |
| 1.2.x | 15.5.x, 15.6.x | Superseded by 1.3.x on the same server. Allowed and Blocked become one Blocking section, a light theme, and the console comes as an image for Docker. Supports a console folder of its own (`DNS_SERVER_WEB_SERVICE_WWW_FOLDER_PATH`), so server updates leave it alone. |
| 1.1.x | 15.5.x | Superseded by 1.2.x on the same server. If you stay on it, use 1.1.3: earlier ones flood the server from Cache, Allowed and Blocked. |
| 1.0.0 | 15.4 | Cannot save Settings on a 15.5 server. Upgrade. |

To update, run the installer again (the same one-line command). It needs no restart of the DNS
service. On Docker, pull the image again: see [Docker](README.md#docker).

---

## v1.4.8 (2026-12-18)

**A sidebar that collapses to a rail of icons, one period for the Dashboard, Clients and Blocking's
Overview, and every section coming back as you left it.** Every feature of the stock console works
as before, through the same API.

Thanks to @Jack2333a, who reported the period and tried all of this before the release.

### Added

- **Collapse the sidebar to a rail of icons.** The round handle on the sidebar's edge, level with
  the brand, collapses it and gives the page 162 px more, for Query Logs, Advanced Blocking and
  every wide table; the same handle, or the command palette, brings it back. Pointing at an icon
  or tabbing to it shows its name, and Blocking, DHCP and Administration show their pages in a
  panel beside the rail. This browser remembers the choice. Phones keep the menu as it was. Asked
  for in [#53](https://github.com/byGarcia/technitium-console/issues/53).

### Fixed

- **The Dashboard and Clients share one period.** A period chosen on either page is the one the
  other opens on, while the console stays open. Clients has no Custom: while the Dashboard is on
  Custom, Clients shows Last Hour and the Dashboard keeps its range. The Dashboard also draws its
  period at the far right, where Clients and Blocking's Overview have theirs. Reported by
  @Jack2333a in [#46](https://github.com/byGarcia/technitium-console/issues/46).
- **Every section comes back as you left it.** Going to another section and back through the
  sidebar used to open the first page of the section with a clean form. Now, as in the stock
  console, it opens on the page you left (Settings, Administration, Blocking, DHCP), with its
  filters and what was open (Zones, Cache, Query Logs, View Logs), and with what you had typed:
  DNS Client keeps its form and its answer without asking again, and Query Logs its table.
  Blocking's Overview also shares the Dashboard's period now. A reload still starts clean.

## v1.4.7 (2026-12-16)

**Edit an Advanced Blocking group's lists as text, a header of its own for each group in that
editor, and Query Logs opening with the newest queries.** Every feature of the stock console works
as before, through the same API.

Thanks to @Jack2333a, who asked for all three.

### Added

- **Edit an Advanced Blocking group's lists as text.** `Edit as text`, beside `Expand all` in a
  group's Lists panel, opens the group's list URLs one kind at a time, one URL per line, with a
  `//` line above a URL as its note. Paste a set of URLs or tidy them up, and `Apply` puts them
  in the group, to be saved like any other change. A URL that was already there keeps its own
  answer and its comments; lines pasted from the JSON may keep their quotes and commas. Asked
  for by @Jack2333a in [#51](https://github.com/byGarcia/technitium-console/issues/51).

### Changed

- **Query Logs opens with the newest queries.** Opening the screen used to show only the form,
  and the list stayed empty until Query was pressed. It now runs the query once on arrival with
  the form as it starts (the first logging app, page 1, newest first, no filters), as pressing
  Query would. With no logging app installed nothing is asked. Reported by @Jack2333a in
  [#50](https://github.com/byGarcia/technitium-console/issues/50).
- **Each group in the Advanced Blocking editor has a header of its own.** A group is several
  panels in a row, and one group ran into the next. Every group now starts under a rule in the
  accent colour, with its name larger and `Delete group` beside it; the first panel is
  `Group settings`. Reported by @Jack2333a in
  [#49](https://github.com/byGarcia/technitium-console/issues/49).

## v1.4.6 (2026-12-09)

**Comments in the Advanced Blocking editor, how many domains each block list holds, Expand all on
every table with row details, and three fixes that bring back the stock console's behaviour.**
Every feature of the stock console works as before, through the same API.

Thanks to @Jack2333a, who reported all three issues and asked for the domain counts and Expand all.

### Added

- **Comments in the Advanced Blocking visual editor.** The app has always accepted `//` and
  `/* */` comments in its config, but the visual editor refused such a config and left only
  `Edit as JSON`. It now opens it, and a save puts every comment back beside what it stood by.
  The comment by a list URL shows under the URL as that list's note, and `Note` in the list's
  details writes or changes it. Asked for by @Jack2333a in
  [#45](https://github.com/byGarcia/technitium-console/issues/45).
- **Expand all.** Every table whose rows open with a `Details` chevron has one button over
  those chevrons that opens them all, and closes them all once they are open: Query Logs, the
  block lists, DHCP scopes and leases, Cache, Apps, the Administration tables and the lists of
  the Advanced Blocking editor. Asked for by @Jack2333a in #45.
- **How many domains each list holds.** Blocking › Lists has a `Domains` column, and each list of
  the Advanced Blocking editor shows its count, with the time the server last read the list in
  the row's details. The server only writes that figure in its log, so the console reads the
  recent log for it: it needs the Logs permission and logging switched on, and a list the server
  has not read in the last two weeks shows no figure. Asked for by @Jack2333a in #45.

### Fixed

- **The period on the Dashboard and on Clients.** Opening another section and coming back
  returned both pages to Last Hour. They now come back on the period that was chosen, and the
  Dashboard on its custom range, for as long as the console stays open, as the stock console does.
  Reported by @Jack2333a in [#46](https://github.com/byGarcia/technitium-console/issues/46).
- **App Config and comments.** The line under the editor called a config with comments
  `Not valid JSON`, although every stock app reads it. It now says `Valid JSON, with comments`.
- **Enter in Query Logs.** Pressing Enter in Domain, Client IP Address, Type, From, To or Page
  Number runs the query, as in the stock console. It used to need a click on Query. Reported by
  @Jack2333a in [#47](https://github.com/byGarcia/technitium-console/issues/47).

## v1.4.5 (2026-12-03)

**Two fixes: Blocking › Settings saves in a cluster, and the one-line installer says why it cannot
go on instead of rolling back.** Every feature of the stock console works as before, through the
same API.

Thanks to @JF62 and @TheWojtek, who reported both and answered every question that found them.

### Fixed

- **Blocking › Settings in a cluster.** Every field on that page is a cluster setting, but with a
  single node chosen in the Cluster Node selector the save sent none of them and still said
  `Settings Saved!`, so the change was lost. In a cluster the page now always loads and saves for
  the whole cluster and offers no node selector; the node Settings remembers is left alone.
  Reported by @JF62 in [#42](https://github.com/byGarcia/technitium-console/issues/42).
- **A field missing in another Settings pane no longer blocks Blocking › Settings without a way
  out.** The save checks all nine panes, but that page shows only one: the warning now says which
  pane holds the field, with `Open Settings › <pane>`. Found while looking into #42.
- **The installer and a web console that does not answer on port 5380.** On a systemd install,
  the installer restarted the DNS service, then looked for the console at
  `http://127.0.0.1:5380`, found nothing (for example, a server serving its console over HTTPS on
  443 only) and rolled back without saying why. It now checks before changing anything, on
  install and on uninstall, and stops with a message to pass `--url` with the address the web
  console listens on. The rollback message names the address it waited on. Reported by
  @TheWojtek in [#43](https://github.com/byGarcia/technitium-console/issues/43).
- **`--url https://127.0.0.1:<port>` works with the server's own certificate.** The installer's
  check refused a certificate issued for the server's name or by a private CA. It only asks which
  files are served, so it no longer requires the certificate to match `127.0.0.1`.

## v1.4.4 (2026-11-27)

**The Docker image says why the server turned it away when HTTPS is involved, and the Dashboard
and the dates get two options of their own.** Every feature of the stock console works as before,
through the same API.

Thanks to @c-le, who reported the HTTPS case with the logs that found it, and to
@varunagarwal-pro for the time zone and the breakdown switch.

### New

- **A display time zone.** `Display Timezone`, in the account menu and in Ctrl K, draws dates in
  UTC or any IANA zone instead of the browser's: lists, chart labels, the heatmap, Query Logs'
  From and To, the custom range and the blocking pill. It is kept in this browser only, and until
  one is picked nothing changes. Written down as deviation 55 in
  [CONVENTIONS.md](CONVENTIONS.md#deliberate-deviations-from-upstream-behaviour). By
  @varunagarwal-pro in [#38](https://github.com/byGarcia/technitium-console/pull/38).
- **Bar or donut for the Dashboard's breakdowns,** and the top three of each Top list drawn as
  such. By @varunagarwal-pro in [#37](https://github.com/byGarcia/technitium-console/pull/37).

### Fixed

- **The Docker image and a server that redirects HTTP to HTTPS.** The console only said it could
  not connect. With `TECHNITIUM_URL` on the HTTP port it now names the HTTPS address to use. With
  single sign-on on, the server reads the browser's scheme from the container and redirects even
  an `https://` `TECHNITIUM_URL` while the console is served over HTTP: the console says so, and
  the README says what fixes it (a reverse proxy in front that sends `X-Forwarded-Proto: https`,
  or the redirect turned off). Reported by @c-le in
  [#40](https://github.com/byGarcia/technitium-console/issues/40).

## v1.4.3 (2026-11-20)

**The one-line installer works again on Technitium's own Linux install, however long the server
has been running, and a round of fixes and small additions.** Quick ranges in Query Logs, records
found by their data and changed several at a time, which list blocks each top blocked domain, Undo
after Block or Allow, and a question before unsaved changes are lost. Every feature of the stock
console works as before, through the same API: checked against Technitium DNS Server 15.6.2. Each
addition is written down, with its limits, in
[CONVENTIONS.md](CONVENTIONS.md#deliberate-deviations-from-upstream-behaviour).

Thanks to @kyleinprogress, who reported the installer problem with everything needed to find it.

### New

- **Quick ranges in Query Logs.** Beside From and To, `15 min`, `1 h`, `24 h` and `7 d` fill
  both fields, from that long ago to now, and run the query from page 1 with the other filters as
  they are. The address bar keeps the two instants, so a copied link asks for the same span. Live
  Update turns them off with the fields. Written down as deviation 52 in
  [CONVENTIONS.md](CONVENTIONS.md#deliberate-deviations-from-upstream-behaviour).
- **Find a zone's records by their data.** Beside Name and Type, `Data contains` keeps the records
  whose Data column contains what you type (an address, a target, a piece of a TXT record), applied
  with Go and kept in the address bar like the other two. The Name filter also finds an
  internationalized name by its Unicode form: `bücher` finds `xn--bcher-kva`. Written down as
  deviation 53 in [CONVENTIONS.md](CONVENTIONS.md#deliberate-deviations-from-upstream-behaviour).
- **Delete, disable or enable several records at once.** A zone's records have checkboxes, and
  `Delete Records`, `Disable Records` and `Enable Records` act on the ticked ones, each sent as its
  row would send it, one after another, with one summary at the end saying how many failed and why.
  Delete and Disable ask first, as the row does. The SOA and the DNSSEC records cannot be ticked.
  Written down as deviation 54 in
  [CONVENTIONS.md](CONVENTIONS.md#deliberate-deviations-from-upstream-behaviour).
- **Which list blocks the Dashboard's top blocked domains.** Top Blocked Domains has a Show lists
  button: one press asks this server about the five names shown and writes beside each the block
  list (or your rule, or Advanced Blocking) that blocks it now. Nothing is asked until you press
  it, and it needs Allow TXT Blocking Report, as Blocking's Count lists does. Each press sends up
  to five lookups from this server, and each one is logged as blocked from this server, so it
  counts in Top Blocked Domains and Top Clients; the line beside the button says so, as Count
  lists does. Written down in
  deviation 46 of [CONVENTIONS.md](CONVENTIONS.md#deliberate-deviations-from-upstream-behaviour).
- **Undo after Block or Allow** in Blocking's check, block or allow bar, on Overview and Rules.
  The `Blocked!` or `Allowed!` alert offers Undo, which deletes the rule again. It is offered only
  when the name was not already one of your rules on that list, and with Delete on it. Enter still
  blocks, as in the stock console. Written down in deviation 2 of
  [CONVENTIONS.md](CONVENTIONS.md#deliberate-deviations-from-upstream-behaviour).
- **Unsaved changes are no longer lost without a word.** With a change in Settings, Blocking ›
  Lists or a DHCP scope's form, leaving it asks first: the sidebar, a link, a Ctrl K jump, the
  browser's Back, Logout, and in Settings the Cluster Node selector. Reloading or closing the tab
  gets the browser's own prompt. Settings' save bar has a Discard button that puts the form back
  as it was saved. Written down as deviation 51 in
  [CONVENTIONS.md](CONVENTIONS.md#deliberate-deviations-from-upstream-behaviour).

### Fixed

- **The one-line installer on Technitium's own Linux install.** That install gives the DNS server's
  folder, web root included, to the `dns-server` account, so the console goes in a folder of its
  own with a systemd drop-in. The installer only did that once it knew the server was 15.5 or
  later, and it read the version from the last three days of logs, where the server writes it only
  on the day it starts. With the server up for a few days it refused the web root instead. It now
  asks the server's own library whether it reads `DNS_SERVER_WEB_SERVICE_WWW_FOLDER_PATH`, and
  reads the logs back to the last start when the library cannot be read. Reported by
  @kyleinprogress in [#35](https://github.com/byGarcia/technitium-console/issues/35).
- **`--dir /opt/technitium-console`** now points the systemd service at that folder too, as the
  install without `--dir` does.
- **When the installer cannot point the service at the console's folder,** it says why, and prints
  the drop-in to add by hand.
- **Custom lists in a web root another account can change** are still not copied by root, on the
  way in or out, but the installer now names them, says where they go and stops before changing
  anything. Copy them yourself and run it again: a list already in place is left as it is.
- **Internationalized names.** Quick Add finds the zone of `www.münchen.test` when the zone is
  `münchen.test`, typed in either form. Blocking › Rules shows `bücher.de` instead of
  `xn--bcher-kva.de`, and says it that way in the row's Delete as a screen reader names it, in the
  question before deleting and in the notices after; the filter finds it by either form. The
  command palette offers its name steps for `bücher.de` too.
- **App configs in a cluster are read from the primary node,** as the stock console reads them: the
  app's Config dialog, the Advanced Blocking visual editor and `Allow in Advanced Blocking` in
  Query Logs. Read from a secondary, a config the cluster had not passed on yet could be shown, or
  taken as the base of a save.
- **Answers that arrive out of order.** Settings, DHCP Scopes and Leases, Query Logs, View Logs,
  the zone list, a zone's records, Cache, Allowed, Blocked, Administration's Sessions and Cluster,
  and Apps with its App Store now draw only the answer to the last thing asked. Before, changing
  the node with a read in flight could leave the previous node's answer on screen, and Save in
  Settings would then send that node's form to the new one. In Query Logs, a Live Update turn still
  in flight when Reset is pressed, or Live Update is turned off, no longer writes the old filters
  back into the address bar. Zone Options, Zone Permissions, DNSSEC Properties, View DS Info and
  Add Zone, closed and opened again for another zone or node before their first read answered,
  could fill in the previous one's values, and Save in Zone Options or Zone Permissions would send
  them to the new one. The More dialog of the Top lists and Configure 2FA had the same gap, and 2FA
  could show a secret the server no longer checks.
- **Enter submits a dialog,** as in the stock console. Enter in a text field of Add Zone, Add
  Record and every other dialog with a main action runs that action, once, and does nothing while
  it is disabled or already running. Enter in a multi-line field is still a new line. Dialogs that
  only delete or remove something are not run by Enter, though the stock console runs the cluster's
  Remove, Promote, Leave and Delete and Unsign Zone that way: written down as deviation 49 in
  [CONVENTIONS.md](CONVENTIONS.md#deliberate-deviations-from-upstream-behaviour).
- **Clients › Actions keeps changes made elsewhere.** Adding a client to, or removing it from, the
  Blocking or QPM Limit Bypass List reads the list again right before saving, so an entry added in
  Settings or another console after the page opened is no longer lost.
- **The menu drawer on a phone** takes the focus when it opens, keeps Tab and Shift+Tab inside it,
  closes on Escape and gives the focus back to the Menu button. While closed, its links are no
  longer reached with Tab behind the page.
- **Long record names.** A record name longer than a line no longer widens the Name column until
  Data has no room, or runs out of its card on a phone: it wraps at its dots, and a label longer
  than the column at its hyphens. The dot between Last Used and Last Modified no longer starts a
  line when they wrap.
- **The zone's SOA** shows its Primary Name Server and Responsible Person on a line each, broken at
  their dots, instead of a few letters at a time; on a phone the Records and SOA cells take the
  whole row.
- **DHCP › Leases** names its Type column.
- **The Dashboard's week by hour** marks the hour in progress as running, and it opens Query Logs
  for that hour, instead of drawing it as an hour with no data while Last Hour shows queries.
- **Enable and Disable on a record keep its expiry TTL.** The stock console sends the Expiry TTL
  left in the record dialog instead, so disabling a record that expires in 3600 seconds after
  editing one with 300 gave it 300, and a record never opened in the dialog lost its expiry. Written
  down as deviation 50 in [CONVENTIONS.md](CONVENTIONS.md#deliberate-deviations-from-upstream-behaviour).

### Changed

- **Sortable columns sort the way they read.** Numbers sort as numbers (TTL 60, 300, 3600, 86400
  instead of 300, 3600, 60, 86400), IP and MAC addresses by their value (10.0.0.9 before
  10.0.0.10), and names naturally (`pc2` before `pc10`). The stock console compares the text
  letter by letter, as
  [DnsServer#1873](https://github.com/TechnitiumSoftware/DnsServer/issues/1873) points out.
- **About** no longer offers Liberapay. GitHub Sponsors, Ko-fi and PayPal stay.

---

## v1.4.2 (2026-11-10)

**Which block list matched a domain, allowing a blocked name for one Advanced Blocking group from
Query Logs, and More on a custom range fixed.** Every feature of the stock console works as before,
through the same API: checked against Technitium DNS Server 15.6.2. Each addition is written down,
with its limits, in [CONVENTIONS.md](CONVENTIONS.md#deliberate-deviations-from-upstream-behaviour).

Thanks to the people who sent and asked for these: see each line below.

### New

- **Blocked by list** on Blocking › Overview. Count lists reads the current blocked
  log once, skips the server's own address, and totals each list. One press looks up
  at most 100 names, most-hit first, and says that each lookup is logged as blocked
  from this server. Before the press it says Allow TXT Blocking Report has to be
  enabled. It looks nothing up when blocking is off or paused, when Allow
  TXT Blocking Report is off, or when the bypass list covers the server's own
  address. A name on two built-in lists counts on both. The Advanced Blocking app
  names only the first list, and the count says that answer is for this server's own
  group. A regex report is counted. The domain check names that app's report, and
  asks one TXT query when the first answer does not already name a list. List URLs
  have their userinfo and credential query values redacted before they are shown.
  A report is only read from an answer the server wrote itself. Contributed by @dpackham in
  [#31](https://github.com/byGarcia/technitium-console/pull/31). Written down as deviation 46 in
  [CONVENTIONS.md](CONVENTIONS.md#deliberate-deviations-from-upstream-behaviour).
- **Allow in Advanced Blocking** in a Query Logs row's menu, when the Advanced Blocking app is
  installed. It adds the blocked name to the allowed domains of the groups you tick, with the
  client's own group already ticked, and changes nothing else in the app's config. A group that
  already allows the name, or a parent of it, is shown as such. Allow Domain still adds the name
  to the server's Allowed Zone, as before. Requested by @jayscovill in
  [#33](https://github.com/byGarcia/technitium-console/issues/33). Written down as deviation 47 in
  [CONVENTIONS.md](CONVENTIONS.md#deliberate-deviations-from-upstream-behaviour).

### Fixed

- **More on the Dashboard's top lists with a Custom range.** The server needs the range's start and
  end for it, and the three More buttons sent neither, so the server answered "Parameter 'start'
  missing". They now send the dates and, with one missing, say which and ask nothing, as the stock
  console does. Reported by @armgenio in [#32](https://github.com/byGarcia/technitium-console/issues/32).

---

## v1.4.1 (2026-11-08)

**A visual editor for Advanced Blocking, a console that runs as its own container, and a console you
can install as an app.** Every feature of the stock console works as before, through the same API:
checked against Technitium DNS Server 15.6.2. Each addition is written down, with its limits, in
[CONVENTIONS.md](CONVENTIONS.md#deliberate-deviations-from-upstream-behaviour).

Thanks to the people who asked for these: see each line below.

### New

- **A standalone container.** `ghcr.io/bygarcia/technitium-console-standalone` runs the console as
  a web container of its own: give it `TECHNITIUM_URL`, and it serves the console and forwards the
  API to your server, with nothing installed on the DNS server. Same tags and the same per-platform
  check as the existing image, which stays as it was. See
  [Standalone container](README.md#standalone-container). Requested by @triptolemus510 in #27, and
  by u/Nervous-Cheek-583 and u/flobernd on r/technitium.
- **The console can be installed as an app**, on a phone or desktop home screen, with its own icon
  and a browser bar that follows the theme. It has no service worker and no offline cache, so what
  you see always comes from the server.
- **Refresh on the Dashboard**: a button beside the period reloads the figures on demand for the
  chosen period, node and custom range. The idea comes from @varunagarwal-pro's dashboard proposal
  for the stock console.
- **A visual editor for the Advanced Blocking app**: `Visual Editor` in the app's row in Apps opens
  its clients, groups, domains, regex and list URLs on one page, checked as the server reads them.
  The JSON stays one click away. Saving changes only what you changed and keeps what the editor does
  not know; a config it cannot keep exactly, it refuses to edit and says why. Requested by u/The4Dees
  on r/technitium.

---

## v1.4.0 (2026-11-06)

**Know who uses your DNS, see every cluster node side by side, and jump anywhere with Ctrl K.**
Every feature of the stock console works as before, through the same API: checked against
Technitium DNS Server 15.6.2. Beside them, this release adds screens the stock console never had.
Each one only uses calls the stock console already makes, and each is written down, with its limits,
in [CONVENTIONS.md](CONVENTIONS.md#deliberate-deviations-from-upstream-behaviour).

### New

- **A Clients page**, first under Monitoring. A strip counts the clients and names the most active
  and the most blocked, with the blocked share of the latest 1,000 queries; a bar shows the busiest
  clients side by side by their share, a click opening one. The list shows every client of the
  period (the stock Dashboard's Top Clients, up to 1,000) with its queries, how much of its latest
  queries was blocked and a `High block rate` tag, with a search, filters (`High block rate`,
  `Quiet`) and an order, all kept in the address bar. A client opens as a card beside the list on a
  wide screen, or as its own page on a narrow one: its DHCP lease (MAC address, host name, scope),
  its last query, Show Query Logs and Copy IP, and from its latest 500 queries the blocked share,
  the cache hit rate, the median response time, its activity over time, its top and top blocked
  domains, its protocols and record types and its latest queries. Without a query logging app it
  still lists the clients and says why the rest is missing.
- **Act on a client from its card:** let it bypass blocking or exempt it from rate limiting
  (Settings' Blocking Bypass List and QPM Limit Bypass List, after a confirmation), and reserve its
  DHCP lease or make it dynamic again, as DHCP › Leases does.
- **A command palette:** Ctrl+K (⌘K on a Mac), or the search field at the top of the sidebar, jumps
  to any page, Settings pane or zone, and takes a typed name straight to Blocking's check, DNS
  Client, Query Logs, the cache, your rules or the settings search. It remembers the last entries
  you ran.
- **Response Time on the Dashboard:** the median, the 95th percentile, the share over 100 ms and a
  histogram of the upstream round trips among the latest 1,000 logged queries. The card says first
  how many of them went upstream, and with fewer than 20 the second figure is the slowest one. Query
  Logs shows each answer's round trip under its response type again, as the stock console does.
- **From query to answer, on the Dashboard:** beside Response Time, a flow of the latest logged
  queries from how the server answered them to what it answered; each kind and code opens Query
  Logs filtered by it.
- **Choose a window on the Queries chart:** dragging across it opens Query Logs from the start of
  its first point to the end of its last, as clicking one point opens that point. It works with the
  mouse, a pen or a finger.
- **Query Logs' Live Update looks live:** a beating dot beside the switch counts the logs that
  arrived since it was turned on, and each new row flashes once as it comes in.
- **Blocking › Settings:** the blocking options have their own page in the Blocking section, and
  `/settings/blocking/` still lands there.
- **Blocking › Lists remembers and saves in one step:** the Next update cell says when the lists
  were last updated, a Block list growth cell keeps the Block List Domains count each time it
  changes (in this browser only) with what each update added or removed, and Save and Update Now
  saves and then asks to update. The Block, Allow and Check bar says as you type whether one of your
  own rules, the name or a parent, already blocks or allows it.
- **Blocking's Overview shows more:** whether blocking is on sits in the header beside the period,
  as a pill (green, amber with the time it comes back, red) with the same Disable menu; checking,
  blocking or allowing a domain is one bar across the page; Total Queries and Blocked show their
  change against the previous period; and **Blocked by client** lists the clients behind the
  latest 1,000 blocked queries, with the query types they asked for.
- **Quick add of a host record:** a name and an address in the zone list's toolbar add an A or AAAA
  record to the zone the name belongs to, with the reverse (PTR) record if you tick it, and the
  notice opens that zone.
- **Zones at a glance:** the zone list opens with cards for all zones by type, their health, how
  many are signed and the last change; a zone opens with cards for its records, its SOA, its name
  servers and its DNSSEC. The open zone, the list's page and filters, and a zone's records page are
  in the address bar, so a reload, a bookmark or a shared link returns to them.
- **DHCP scope usage:** each enabled scope shows how many of the addresses in its range are leased,
  Dynamic and Reserved, as a share and a bar that turns amber above 80%.
- **The login's password field** can show what was typed and says when Caps Lock is on.

### On a cluster

Each node keeps its own cache, query log, DHCP leases and copy of the block lists, and the stock
console shows one node at a time. On an initialised cluster, `All nodes` lays them side by side. A
node that does not answer is named once with the server's message and left out of the comparison.
These views are new: if you run a cluster, a report of how they behave on yours is welcome.

- **Zones:** every zone with its type and serial on each node, and whether it is healthy, only on
  some nodes, has a serial that differs or is disabled on a node, with filters for each.
- **Cache:** how many records each node holds at the domain you are browsing, one row per record
  with each node's time left (or `not cached here`), and filters for the records on every node or on
  some only. Flush Cache and Delete still act on the node chosen.
- **Query Logs:** the query sent to every node, the newest entries of all of them in one table with
  a Node column and each node's own total for the filters. Only the newest page is offered in this
  view, and Live Update follows every node.
- **DHCP:** every node's leases and scopes together with a Node column. Converting or removing a
  lease and enabling, disabling, editing or deleting a scope act on the row's node, and a scope of
  the same name on two nodes counts as two.
- **Block lists:** each node's Block List Domains, when it last updated its lists and when it
  updates them next. Update Now becomes Update Now on All Nodes, the same call: the server already
  passes it on to every node.
- **Administration › Cluster** splits a period's Total Queries by node and compares a curated set
  of the nodes' settings side by side, the ones that differ first, with "Show only differences".
- **The Dashboard's Queries** can draw one line per node with `Compare nodes`.

These views keep their choice in the address bar (`?nodes=all`), and each node has the same colour
in all of them.

### Every screen redrawn

- **A sidebar grouped by task:** Monitoring, DNS, Network, Tools and System, with Query Logs and
  View Logs as entries of their own; Blocking, DHCP and Administration unfold their screens in the
  sidebar instead of tabs under the title, and the page you are on is always in view. The top reads
  Technitium Console with the console's version, beside Technitium's mark redrawn in a blue tile;
  the server's domain and version sit in a card above the account, each with its Update mark. The
  same mark is on the login, About and the browser tab.
- **The account menu reads in groups**, each entry with an icon and Logout apart, in red.
- **The login screen:** the form on a floating card beside a cover that names the console, in both
  themes and at phone width. Nothing the form sends has changed.
- **The Dashboard's figure cards** drop their curved coloured edge for a straight bar and mark the
  latest reading on each trend; Last Hour shows a live dot while it refreshes by itself.
- **Zones:** the list keeps only Name and Type above it and puts every action in one row menu in
  the stock order, split into groups with an icon each. A zone shows its state, type, serial and
  last change under its title, a summary of its records by type that filters when pressed, and
  compact records. Disable Zone and Delete Zone move to the foot of the zone's page, and Delete
  Zones waits for a selection.
- **Cache reads like a zone:** the open node is the header, with its path, Refresh, Delete and
  Flush Cache, then cards for its records by type, the time left before the next one expires, how
  many are stale, their DNSSEC states and the servers that answered; a record kept past its TTL is
  marked `Stale`. The open node and the record type are in the address bar.
- **Apps opens with four cards** (installed apps and their store status, classes by kind, what
  serves Query Logs, what APP records can use), and the installed apps and the App Store are tables
  with a search and More Details under the row. App Config numbers its lines and says whether the
  text is valid JSON.
- **DNS Client draws the answer:** cards for the response code, the answer by record type, the
  server and the header flags; the Question, Answer, Authority, Additional and Extended DNS Errors
  sections as tables; the JSON as its own tab; and the query in the address bar so a link repeats
  it. The empty card lists your recent queries to run again with one press.
- **DHCP reads like Cache and Zones:** one line per lease and per scope with the rest under Details,
  a search and a State filter, and a scope that opens as its own page with cards for its pool,
  leases, reservations and options.
- **Logs reads like Cache:** View Logs opens with cards for the log folder over a one-line-per-file
  table, and an open file becomes its own page. Query Logs opens with cards for the page on screen
  that set the matching filter, keeps its filters inside the results card, and keeps the query in
  the address bar.
- **Settings reads as one form:** one menu at the left with the sub-sections, a search that narrows
  the rows and counts matches in every sub-section, each field's help under its label, and a save
  bar at the foot of the window that says what would change. Backup, Restore and Flush Cache move to
  the header.
- **Administration reads like the rest:** Permissions is one matrix of sections by groups and
  users, about a third of its old height; Users, Groups and Sessions are data tables with a search;
  SSO and LDAP show whether they are enabled and configured.
- **Blocking reads like Cache and Administration:** Overview and Lists open with a strip of figures,
  every list is one card with its controls in the toolbar and its count in the foot, and Rules' tree
  is the same card with a trail to the node.
- **My Profile is a page** (`/profile/`) instead of a dialog: your sessions in a filterable table
  where you can also create an API token, beside your profile, password and two-factor, groups,
  last logins and the theme.
- **About:** the server is the header, with the console's mark, its domain and what is running on
  one line; Technitium's sections are blocks of link rows, every sentence as the stock console
  writes it. The console's column starts with Support the Console, in its own colour, saying that
  these donations go to the console's author while Technitium's Donate supports the DNS server.
- **Every dialog reads like Add Zone:** labels above their fields, short fields in pairs, choices as
  tiles, one surface without lines under the title or over the buttons, and a red warning sign on a
  confirmation that deletes. Choosing a file is a drop zone.
- **Tables, buttons and states:** lighter table headers and flat pagination; flat buttons, with
  icons on the main actions; destructive buttons outlined in red on a page and solid red in the
  dialog that confirms; states as a dot and a word; the period picker as a joined group; results
  that float in the bottom right corner; skeleton bars while loading; and every save bar with its
  buttons at the right and Save last.

### Fixed

- **Zones:** a zone that does not exist shows the server's own message, as the stock console does,
  instead of "Unable to connect to the server". On the way: the refresh beside a zone's title, the
  IDN title, the status colours, the expiry with its seconds, the catalog's own name, `Properties`
  in the DNSSEC menu and the `seconds` after the SOA timers.
- **Query Logs:** the pages do nothing while Live Update is on, as in the stock console.
- **DNSSEC Properties:** the three notes under the keys are the stock console's own, the key
  generation choice has its *Key Generation* label, the DNSKEY TTL says its default and is saved
  with *Update TTL*, the warning about waiting for the old TTL is back, and the NSEC3 fields say
  their valid ranges.
- **DNS Client:** Import asks first, as the stock console does. Enter resolves, a pasted URL is cut
  to its host, choosing the recursive resolver or the system DNS sets the protocol to UDP, a server
  typed by hand joins the list, and an error shows the reason under it too.
- **DHCP Leases:** converting or removing a lease on a sorted table acts on the row clicked. It
  could act on another lease.

## v1.3.4 (2026-10-21)

**Two display fixes, both reported by users.** Still Technitium DNS Server 15.6.2: no API changes.

- **View Logs: a log file reads from the top again.** A file that starts with a run of zero bytes,
  which an unclean shutdown can leave, showed an empty viewer until you scrolled down. That run now
  takes no room; Download still gives you the file exactly as it is. Reported by @Colossus5000 in
  [#20](https://github.com/byGarcia/technitium-console/issues/20).
- **Top Clients: no stray dot under an address, and the count on its line.** A client with no
  resolved name, which is most IPv6 clients, showed a `.` under its address. The stock console
  writes it there; this one now leaves that line out, in the Dashboard's card and in the Top 1000
  list. The Queries count and the row menu sit on the client's line again. Reported by @armgenio in
  [#22](https://github.com/byGarcia/technitium-console/issues/22).

## v1.3.3 (2026-10-19)

**Behaves like the stock console in every place a census found it did not.** After a report that
the DNS Client server list did not open, every change and click handler of the stock console was
compared with this one, and each difference found was fixed. Still Technitium DNS Server 15.6.2:
no API changes.

- **DNS Client: the server list opens again.** The arrow next to *Server* showed nothing, because
  the browser filtered the list by the text already in the field. It now always lists every
  server, and choosing one also sets the protocol, as the stock console does. Reported by @JF62 in
  [#15](https://github.com/byGarcia/technitium-console/issues/15).
- **DNSSEC: Add Key works with its defaults.** It opened as a Key Signing Key with an automatic
  rollover of 30 days, which the server refuses. The rollover now exists only for a Zone Signing
  Key and follows how the key is generated, in Add Key and in Sign Zone.
- **Cluster: the node selects act on the node chosen.** Zones reloads its list from the node (and
  stays on its page), Cache lists, flushes and deletes on it, View Logs and Query Logs follow it,
  and DHCP locks the node while a scope is being edited. With no node chosen they show this server
  instead of a dash.
- **Records: the add and edit form does what the stock one does on its own.** Changing the type
  empties the previous type's fields and leaves the TTL empty so the server applies its default
  (it was sent as 3600, wrong for NS). FWD records get *Use "This Server"*, APP records fill
  *Record Data* from the class's template, and SVCB parameters offer the known keys again. The
  records filters apply on *Go*, with a *Page Number* field, as in the stock console.
- **Zones:** *Zones Per Page* and *Records Per Page* are remembered, and up to 500 records per page
  are offered again. Zone Options' tabs and override boxes follow the catalog chosen. Add Zone
  preselects the cluster's catalog, reads the TSIG keys again for a secondary, and keeps a chosen
  zone file when the zone type changes, as Import Zone does when switching to the text editor.
- **Quick lists.** *None* in the TSIG Quick Add empties the list instead of adding a key named
  `none`; *None* in the forwarders' Quick Select also goes back to UDP; and picking the line
  already chosen in any list does nothing, as in a native select.
- **Login:** the 30 second OTP timeout starts the form over, and the automatic login of a fresh
  install no longer opens the OTP panel. **SSO and LDAP:** a group map to a local group that no
  longer exists shows and saves the first group, as the stock console does. **Dashboard:**
  *Custom* reloads at once when both dates are already set.
- **The update dialog has a Copy button** beside each command.

## v1.3.2 (2026-10-18)

**An update notice, and a hardened installer.** The console now tells you when there is a newer
one, and an audit of the whole product tightened the installer and the release workflow. Still
Technitium DNS Server 15.6.2: no API changes, all 132 endpoints are covered.

- **The console tells you when a newer console is out**, the way the server does for itself: an
  *Update* mark next to *Web Console*, and a dialog with the release notes and the two commands
  to update. It asks at most once a day, through your own DNS server, and only announces releases
  made for the server you run. It follows *Check for update* in *Settings › General*. How it works
  and what leaves your network: [README](README.md#keeping-it-up-to-date).

**Security**, from an audit of the whole product:

- The installer no longer trusts a group-writable root folder that carries a POSIX access control
  list: there the group bits can stand for another account that may write, and that account
  could race root's copy and make it write or delete outside the console folder. Where neither
  `ls` nor `getfacl` can show lists (BusyBox without the acl package), group write is not trusted
  at all, and the installer says how to fix it.
- The installer no longer creates a folder just because the running server's environment names
  it. Only `/opt/technitium-console` is created that way; any other new folder has to be created
  by the administrator first.
- On a Docker host, the commands the installer prints quote the Compose service names it reads,
  and strip control characters from every name it shows, so a label set in an image cannot add a
  command to the line you paste or rewrite the screen.
- `--version` accepts only a release tag, so it can no longer point the download at another
  repository's release.
- The release workflow now unpacks the build job's artifact outside its checkout and accepts only
  the tarball and its checksum, so nothing from the job that runs npm can replace a script the
  release job runs.
- Links that come from the server, such as the update notice's, are followed only when they are
  http or https. The zone records filter no longer blanks the console on a pattern that is not a
  valid expression. The update check refuses oversized queries and names longer than DNS allows.

## v1.3.1 (2026-10-17)

**Technitium DNS Server 15.6.2.** The server release makes the Dashboard's figures links to Query
Logs and rewords one warning, and this console now does the same. No API changes: all 132
endpoints are still covered.

- Dashboard: clicking Total Queries, a response code (No Error, Server Failure, NX Domain, Refused)
  or a response type (Authoritative, Recursive, Cached, Blocked) opens Query Logs filtered to it,
  as in 15.6.2. Clients and Dropped are not links.
- Edit Zone File and Import Zone: the SOA serial warning now says that secondary zones will also
  need a manual resync.
- The note parity check now also compares the end of each note. It missed the reworded warning
  because the old text still matched at the start.

## v1.3.0 (2026-10-16)

**A Dashboard that answers at a glance, Blocking that explains itself, and every screen at home on
a phone.** Same API and same behaviour as the stock console: checked against Technitium DNS
Server 15.6.1.

- Dashboard: every figure, the Queries chart, a week by hour, Server, the three top lists and the
  three breakdowns (now stacked bars) fit in the first screen. Each figure shows its trend and its
  change against the previous period of the same length; Clients has no change for Last Week and
  Last Year, where the server cannot give a comparable number. Clicking a chart point, a slice, a
  bar or an hour opens Query Logs filtered to it.
- About: two panels for the console itself under Server: its version, license, source, release
  notes, where to report a problem or share an idea, and how to support it.
- Cache: one panel instead of two. The Domain field on top, the path of the current name with
  Refresh and Delete, the names under it as chips that open them, and each record on one line with
  its details underneath.
- Blocking › Overview: Check a domain says whether this server blocks a name and why (which block
  lists, which of your rules, or which allow rule lets it through), next to Block and Allow.
- Blocking › Lists: comment lines act as group headings. Add, rename and ungroup groups, add lists
  into a group and move lists up and down. The save bar says what changed and the tab is marked
  while changes are unsaved.
- Blocking › Rules: deleting from the table no longer asks and offers Undo for a few seconds. The
  tree view and Flush still ask.
- Settings: since Save Settings sends all nine panes, the save bar names the panes holding a change
  it would send, with how many fields each, and their tabs are marked. A field put back as it was
  does not count.
- Settings › General, Web Service and Optional Protocols, and Administration › SSO, have a section
  index: a strip that stays at the top while you scroll and marks where you are, or a column beside
  the form on wide screens. Permissions' strip now stays at the top too.
- The save bar of Settings and the other long forms no longer disappears behind a section title
  scrolling under it.
- The sidebar marks Blocking when blocking is off or paused, with the time it comes back.
- Blocking's three tabs have a one-line subtitle saying what each is for.
- Login: a cover beside the sign-in form, in both themes and at phone width. The form, its steps
  and its messages are unchanged.
- Query Logs: the filters fit in two bands, Live Update is a switch in the header, rows stay on one
  line with the full value on hover, and the response colour is a pill instead of a tinted row.
  Below 960 px the filters fold under their title and say which ones are set, so the first results
  are on the first screen of a phone.
- Tables never scroll sideways: when one does not fit, each row becomes a block with its name and
  actions first and the other columns labelled underneath (Zones, records, Cache, Users, Sessions,
  Query Logs, DHCP, Cluster, Recently Blocked).
- View Logs: the log fills the window and long lines wrap, lined up under the message, instead of
  being cut at the right edge. Copying gives the original text.
- Panel titles sit one step above table headers.
- Fields, dropdowns and buttons share one height. Domain names and list URLs no longer break in the
  middle of a word, and a new check (`npm run lint:breaks`) keeps it that way.
- Session rows keep the user agent to two lines.
- The installer accepts a web root whose files root's own group can write. Technitium's install
  script leaves every file of its console as root:root 0664, so since 1.2.3 upgrading or
  uninstalling over a stock web root, or over a console a server update had written into, stopped
  with "root-owned, non-shared regular file required". Write by any other group or account is
  still refused.

## v1.2.4 (2026-10-12)

**Technitium DNS Server 15.6.1.** The server release changes one note in its own console, and
this one now says the same. No API changes: all 132 endpoints are still covered.

- LDAP Authentication: the note on how the LDAP server name is resolved is now two notes, one for
  Windows and one for Linux, as in 15.6.1. The Linux one asks for `127.0.0.1` in
  `/etc/resolv.conf`.
- The note parity check no longer counts a note as present on a run of words it shares with
  another note. That is how the new Linux note passed before it was here.

## v1.2.3 (2026-10-04)

**Security hardening and live figures that survive minute reloads.** The root installer
rejects filesystem paths that non-root accounts can change, session cleanup preserves
newer logins, and private DNSSEC fields travel in POST bodies. Last Hour retains the
queries the server has not consolidated yet, and Recently Blocked follows its count.

- Last Hour keeps pending live readings across minute reloads on the Dashboard
  and Blocking Overview, discarding them only when the server's UTC minute
  boundary includes them. Quiet intervals retain their place in the chart.
- Recently Blocked follows the Overview's Blocked count, keeps the last good
  rows during refreshes, and discards late responses after context changes.
- Dashboard Top five lists show their position and a subtle proportional bar.
- Adding a rule keeps a closed tree's selection and only opens an added domain
  in a list the current user can view.
- The sortable-column parity check fails when its upstream snapshot is absent
  and accepts an explicit snapshot path.
- Root installer publication, restore and custom-list migration reject writable
  service-owned trees, links, special files and ambiguous pathnames. State and
  staging use protected root-owned storage; state and systemd changes use unique
  temporary files. Unsafe trees are refused without changing their ownership.
- DNSSEC signing and private-key import send PEM fields in POST form bodies.
- Logout revokes the displayed session, and expiry responses preserve tokens
  belonging to newer sessions or other tabs.
- Update the development-only jsdom dependency undici from 8.10.0 to 8.10.2 to
  include its published security fixes.

**Installer migration:** existing service-owned or group-writable console, backup or
state trees are refused. Use a fresh root-owned console folder or a dedicated console
volume mounted read-only in the DNS server. The installer does not repair ownership
in place. See [Installing](README.md#installing) and [Security](SECURITY.md).

---

## v1.2.2 (2026-10-03)

**Blocking › Overview moves in real time too, and the live charts stay still.** The live Last Hour
of 1.2.1 left two things to finish. Blocking's Overview, which reads the same figures as the
Dashboard, now follows the server as queries arrive and reloads every minute like the Dashboard.
And the charts no longer replay their entry animation on every live update, nor switch back on a
series you had switched off in the legend.

- **Blocking › Overview, Last Hour:** Total Queries, Blocked, their sparklines, the queries over
  time bars and the blocked share ring follow the server every 2 seconds, on the node or the whole
  cluster you are viewing. The page also reloads once a minute, and not while its tab is hidden.
- **The charts take new figures in place.** On the Dashboard every chart was rebuilt, and animated
  again from scratch, every 2 seconds, even with no new queries. Now a reading that brings nothing
  draws nothing, and one that does moves the chart without animating it.
- **A series switched off in the legend stays off** until the next minute reload, as in the stock
  console. With 1.2.1 it came back within 2 seconds.

---

## v1.2.1 (2026-10-03)

**Last Hour moves in real time, the row menus are back, and Technitium 15.6 is supported.** With
Last Hour selected, the query counts and the Queries chart follow the server as queries arrive,
and in a cluster they now add up every node. Query Logs entries and the Dashboard's top lists have
their row menus again, to query the DNS server, open the matching logs, or allow and block a
domain. On Technitium 15.5 or later with systemd, the installer now sets up the dedicated console
folder by itself.

### Technitium 15.6

- **Settings › Cache › Prefetch has the new Enable Cache Prefetch switch.** Since 15.6 a Prefetch
  Trigger of 0 no longer turns prefetching off, so its "set 0 to disable prefetching" hint is gone
  too. On a 15.5 server the switch shows unchecked and has no effect, as the server ignores it.
- **Administration › Cluster shows each node's version under its name**, once the server reports
  it. A remote node gets one after its first heartbeat.
- The 15.6 fixes in the stock console's DHCP screen did not apply here: this console never builds
  markup from those values.
- Console 1.2.0 keeps working on a 15.6 server. It just does not offer the new switch, and saving
  Settings leaves it as it was.

### Fixes

- **Logs › Query Logs fits narrower windows**
  ([#4](https://github.com/byGarcia/technitium-console/issues/4)). Under about 1366 pixels, Domain
  and Answer were squeezed to a character wide and the rest of the table hid past the right edge.
  They now keep a readable width, and the table fits down to small laptop windows.
- **The Dashboard's Cluster view adds every node up.** It showed the node serving the console
  alone, because the console never told the server it wanted the whole cluster. Blocking ›
  Overview and the More dialogs had the same fault and are fixed too.
- **Blocking › Overview: each Your Rules number sits over its own word**
  ([#5](https://github.com/byGarcia/technitium-console/issues/5)), so the card reads like the other
  three.

### Dashboard

- **Last Hour now moves in real time.** Between the minute refreshes, the query counts, the
  Queries chart and the response types follow the server's own counters every 2 seconds, on the
  node or the whole cluster you are viewing. Clients, query and protocol types and the top lists
  still update once a minute, as the server only counts them that way.
- While the browser tab is hidden the Dashboard asks for nothing, and it catches up as soon as you
  come back.
- **Last Hour refreshes every 60 seconds.** The selected period and cluster node stay in place.
- Other periods do not poll: their data does not change as the current minute advances.
- Requests never overlap, and the current figures stay visible during a refresh.

### Row menus

- **Query Logs entries open in DNS Client again**
  ([#4](https://github.com/byGarcia/technitium-console/issues/4)). Each row's menu offers Query
  DNS Server, then Allow Domain or Block Domain, as in the stock console.
- **The Dashboard's top lists and their More dialogs have their row menus back**: Show Query
  Logs, Query DNS Server, and Block Domain or Allow Domain. Jumping to DNS Client or Query Logs
  fills the form and runs the query, on the cluster node the Dashboard is showing.
- **Administration › Sessions: each row's details button is now View User Details**, the stock
  console's wording for it.
- DNS Client now sends its cluster node with the query, and the More dialogs ask the node the
  Dashboard is showing. Both used to answer from the node serving the console.

### Installer

- On Technitium 15.5 or later with systemd, the installer now creates and owns
  the dedicated console folder and service drop-in itself. It publishes before
  the single restart, verifies the running service, and rolls back to the stock
  console if activation fails.
- Reinstalling or updating the console in that folder does not restart the DNS
  service. Uninstall switches back to the stock console before removing the
  folder, and refuses to remove a drop-in changed by the administrator.
- `--no-configure-service` keeps the previous replacement mode available.

---

## v1.2.0 (2026-10-02)

**Allowed and Blocked are now one Blocking section, and Docker gets an image.** Overview, Rules
and Lists: what blocking is doing, your own rules and your lists, each in one place. It is a deliberate exception
to "design only", written down with its limits: it calls only endpoints the server already has,
with the stock console's own actions and wording, and Settings › Blocking is left exactly as it
was. If Technitium runs in Docker, a small image now copies the console into a volume that the
official server serves, and updating it restarts nothing: see
[Docker](https://github.com/byGarcia/technitium-console#docker). There is a light theme now, and
it follows your system unless you pick one. On the way, the Dashboard's chart learned to tell the
time the way the stock console does.

### 🌗 Light theme

- **Change Theme is back** in the account menu, as in the stock console: Use System Theme
  (default), Light Theme and Dark Theme, applied the moment you click. Asked for by @scgf in
  [#1](https://github.com/byGarcia/technitium-console/issues/1), and by @armgenio in
  [#2](https://github.com/byGarcia/technitium-console/issues/2).
- **It remembers what the stock console remembers.** The choice is kept under the same browser
  key, so if you picked Light in the stock console you get Light here without doing anything, and
  the other way round. Follow the system and it changes when your system does, without a reload.
- **The light palette is measured, not inverted.** Every text colour reaches 4.5:1 on every
  surface it is drawn on, field borders and the focus ring reach 3:1, and the chart colours were
  checked against each other again on white, including for red-green colour blindness. Technitium's
  amber stays the fill; where amber is text on white it darkens so it can be read.
- **Amber is not offered.** The stock console's fourth theme is not drawn; a browser that has it
  stored gets Dark, and its choice is left as it was.
- The charts repaint when the theme changes, and series you switched off stay off.

### ✨ The Blocking section

- **Overview.** Total Queries and Blocked with a trend line under each and Blocked's share of the
  total, Block List Domains and Your Rules. Blocking's status, with Disable for the stock console's
  eight durations and, while paused, the time it comes back. Allowed against blocked over time as
  stacked bars, and a ring with the blocked share, for the Dashboard's five fixed periods and with
  its node selector and memory. Top Blocked Domains with **Allow Domain** and Top Domains with
  **Block Domain**, in a menu on each row, as on the stock Dashboard. And Recently Blocked: the last
  ten blocked queries, from the app that logs them.
- **Rules.** Every domain you blocked or allowed by hand in one table, filtered by All, Blocked or
  Allowed with their counts, searchable, and paged 50 at a time however many there are. Delete
  asks as the stock console asks. **Tree** switches to the domain tree you already know. Import,
  Export and Flush sit at the foot, each for Blocked or Allowed.
- **Block or allow a domain.** One field with Block and Allow, on Overview and on Rules. Enter
  blocks, as the stock console's form does.
- **Lists.** Each block list URL is a row: its readable name when it is in the Quick Add
  catalogue, an Enabled switch, its type and Remove. Add a block list or an allow list by URL or
  with Quick Add. Changes wait in a bar with Save and Discard, so even Quick Add › None can be
  undone, and Save sends only the list URLs, cleaned as Settings cleans them. Block List Domains,
  Allow List Domains and the next update come with **Update Now**, and the figures say they are
  updating until the server has finished.
- **More lists in Quick Add.** On Lists, Quick Add has a search field that filters by name or by
  the list's host, and after Technitium's catalogue it offers more lists chosen by this console,
  under More lists. Settings › Blocking offers Technitium's catalogue as before.
- **Old addresses still land.** `/allowed/` and `/blocked/` open Rules filtered to that list, and
  the filter stays in the address, so it survives a reload.
- **Nothing hides for want of a permission.** A panel you cannot view shows a padlock and the
  permission it needs; a control you cannot use is disabled and says why. The section appears for
  anyone who can view Blocked or Allowed.

### 🧰 Installer

- **`ghcr.io/bygarcia/technitium-console`**, for amd64, arm64 and arm/v7, on Technitium 15.5 or
  later. It carries this release's tarball, byte for byte, checks it against its checksum again
  every time it runs, copies the console into the volume and exits. Pin `:1.2.0`, follow `:1.2`,
  or take `:latest`.
- **On a Docker host the one-line installer prints the exact steps** for your containers, with
  their own container, service, file and volume names: in, and with `--uninstall`, out. It used to
  print a command that did not work (`sudo sh --dir …`) and a layout that 15.5 no longer needs.
- **Installing into a container's own files is called out**: they are gone the next time the
  container is recreated.
- **A folder holding only your `json/*-custom.json` lists counts as empty**, so they can be in
  place before the first install.
- **`--dir /` is refused.** It used to fall back to the server's own web root and install there.
  A folder holding a DNS server's configuration (`dns.config`, `zones/*.zone`…) is refused too,
  whatever else is in it.
- **Stopping the installer stops it.** A Ctrl-C or a `TERM` in the middle of a run used to clean
  up its working files and carry on without them; now the run ends there, and the next one picks
  up from a clean slate. A run it refuses leaves nothing behind, not even an empty
  `/var/lib/technitium-console`.

### 🛠 Fixes

- **The Dashboard's chart tells the time as the stock console does.** The console never asked the
  server for UTC (`utc=true`), so the hours on the axis were the server's clock and not yours, and
  shifted whenever the two sit in different time zones. It now asks for UTC and labels the hours in
  your local time, as the stock console does.
- **The Allowed and Blocked tree, now Rules › Tree, has no cluster node selector**, which the stock
  console only has on Cache, and after a change it reads the tree back from the primary node, as
  the stock console does.
- **No stray scrollbar beside the section tabs.** Chromium on Linux drew one next to the tabs of
  Settings, Logs, Administration and DHCP.
- **Drop-down lists show their options whole.** A list is now as wide as its longest option,
  within the window, and scrolling it no longer closes it.
- **Big figures stay inside their cards on the Dashboard.** A Block List of millions of domains
  ran out of its card in Server. Server now has two columns while it sits beside Queries, so nine
  characters fit at full size, and any figure that is still too long for its card is drawn
  smaller instead of spilling out. Reported by @armgenio in
  [#2](https://github.com/byGarcia/technitium-console/issues/2).

### 🧪 Under the hood

- Overview, Rules and Lists are also tested against responses recorded from a real server, and
  the rules table against 10,000 rules.
- `CONVENTIONS.md` writes the Blocking section down as a deliberate deviation, with its four
  limits and the two behaviours a maintainer would not guess.
- Every image is checked on each of its three platforms to carry exactly the release's tarball
  before `latest` and `1.2` move to it.
- Every push to `develop` builds `ghcr.io/bygarcia/technitium-console:develop`, the same way a
  release is built, for trying changes before they are released. It is not for production, and it
  never moves `latest` or a version.
- New issues start from a Bug report or Feature request form, which asks for the console and
  server versions and labels the issue.
- Everything in the repository is in English, and `npm run lint:language` now reads every file,
  not only `src/`. The notes from the design process, which were in Spanish, are no longer part
  of the repository.

---

## v1.1.3 (2026-09-30)

**Cache, Allowed and Blocked stop hammering the server.** Please update: these three screens had a
bug since 1.0.0 that kept asking the server for the root of the tree, hundreds of times a second,
for as long as the screen was open.

### 🛠 Fixes

- **Cache, Allowed and Blocked load once.** The screen re-ran its own first load after every
  answer, so it flooded the server's API while open and jumped back to the root whenever you
  opened a node in the tree. Opening a node now stays on it.

### 🧪 Under the hood

- The tests for those screens now answer by domain, as the server does. The old ones answered the
  same thing to every request, which is why the loop was invisible to them.
- Every section was opened against a server with real data and its requests counted: none asks
  for anything more than twice.
- A new check, `dev/check-endpoints.mjs`, confirms that every API endpoint the stock console of
  15.5.1 uses is covered here too: 132 of 132.

---

## v1.1.2 (2026-09-30)

**Sign in with SSO works from any page.** A one-line fix found on the first real install, the
evening 1.1.1 came out.

### 🔑 Single Sign-On

- **"Sign in with SSO" no longer gives a 404.** If your session expired while you were on, say, the
  Dashboard, the login appeared right there and its SSO link pointed at `/dashboard/sso/login`,
  which does not exist. It now always goes to the server's `/sso/login`.

### 🧪 Under the hood

- A test now fails on any link or image in the interface that would resolve against the page you
  happen to be on. This is the second path of that kind found in one day, so it gets a guard.

---

## v1.1.1 (2026-09-30)

**A clean uninstall on Docker, and the header keeps up with the server.** Found by installing 1.1.0
from its own release, exactly as the README says to.

### 🧰 Installer

- **`--uninstall` finishes when the console's folder is a mount point**, which it is in the
  Docker layout. It used to empty the folder and then stop with `Device or resource busy`. Now it
  empties it, removes it if it can, and if it cannot, tells you to unset the variable before
  restarting instead of offering a restart that would serve an empty folder.

### 🖥 Interface

- **The tab title, the header and About follow the server.** Rename the server or update it, and
  they change the next time Settings loads, as the stock console does. They used to stay as they
  were when you logged in.
- **The highlighted option of a dropdown stays in view** while you move through it with the
  keyboard.

### 🧪 Under the hood

- The last Spanish names left in the code are gone, and the check that keeps the code in English
  now knows them.

---

## v1.1.0 (2026-09-30)

**Ready for Technitium DNS Server 15.5.** Version 1.0.0 was built for 15.4 and, on a 15.5 server,
could not save Settings at all: 15.5 removed Auto Prefetch, and 1.0.0 still required its two
fields. Everything 15.5 and 15.5.1 changed in the stock console is here, and the installer can now
keep the console in a folder of its own, so a server update no longer puts the stock one back.

### ✨ New in Technitium 15.5, now in the console

- **Administration › LDAP Authentication**: every field, the group map, Test Connection, and the
  bind password kept masked.
- **Edit Zone File** for Primary and Forwarder zones, from the zone's Options menu and from the
  zone list. Other zone types show **View Zone** instead.
- **LDAP users**: Local, Remote/SSO and Remote/LDAP accounts each get the right menu entries,
  profile fields and 2FA options.
- Blocking's new rules, the Docker note under Web Service, and the refreshed block list catalogue.

### 🧰 Installer

- **A folder of its own.** On 15.5 or later, point the server at a folder with
  `DNS_SERVER_WEB_SERVICE_WWW_FOLDER_PATH`, a variable contributed to Technitium for this very
  purpose ([#2138](https://github.com/TechnitiumSoftware/DnsServer/pull/2138)), and the console
  lives there, untouched by server updates. See *Installing* in the README.
- **It only ever writes into a console.** It refuses a folder that is neither Technitium's console
  nor its own, trusts only the real server process, does not follow symbolic links, uninstalls
  only what it installed, and checks every download against the release's published checksum.

### 🛠 Fixes

- **Settings saves again** on 15.5.
- **Settings follows the node you pick**, on a cluster and on a single server alike, and after you
  move the web service to another port or protocol the console follows it there.
- **Single Sign-On**: the Redirect URI shown in Administration › SSO is the right one again.
- **Your account**: Configure 2FA asks before turning 2FA off, Change Password shows your username
  and the code's help, success messages close the dialog and appear on the page, and Create API
  Token shows the new token on its own with its warning. Logging in with the factory password
  opens Change Password straight away, as it should.
- **Nineteen explanations and notes** that had gone missing are back, most of them under the Zone
  Options choices.

### 🔒 Security

- Opening the console at an address with a doubled slash (`https://host//`) could have sent the
  session token to another host; the server's security headers blocked it, and now the console
  never gets that far.
- A saved session that fails when the console starts is cleared.
- None of the cross-site scripting issues fixed in Technitium's own console in 15.5 and 15.5.1
  applied here.

---

## v1.0.0 (2026-09-07)

**First public release.** The whole Technitium DNS Server 15.4 console, rebuilt: twelve sections,
real addresses you can bookmark and reload, a layout that works on a phone, and a one-line
installer that puts it in place and takes it out again.

### ✨ Highlights

- **Same console, new interface.** Every screen, dialog, text and step of the stock console, against
  the same API. Nothing changes on the server.
- **Works on a phone.** No section overflows at 390 px; tables reflow and the navigation collapses.
- **Cache, Allowed and Blocked as a real tree**, full height beside the records, with the path you
  are on written out.
- **An installer you can trust with your DNS server.** It keeps your custom lists, survives being
  interrupted, never restarts the DNS service, and uninstalls back to the original.

### 🛠 Fixes on the way to 1.0

- Sortable columns restored in the App Store and the installed apps list.
- Loading no longer looks like an empty list.
- The App Store is far shorter to scroll: descriptions show two lines, with the rest one click away.
