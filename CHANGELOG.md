# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [0.0.40] - 2027-01-01

### Fixed

- **Tasks no longer loses your dates, priority or recurrence on tracked tasks.** In some lines the plugin placed the `tt-id` after Tasks' data, and Tasks stopped reading it. This happened with a block ID (`^id`), fields in Dataview format (such as `[due:: ]`), tags after the fields, the `📆` `🗓` `⌛` emojis, emojis with an invisible variation selector, or several IDs after `⛔`.
- Links to a block (`[[note#^id]]`) now keep working on tracked tasks: the `^id` stays at the end of the line.
- Lines where the `tt-id` was already well placed are no longer rewritten.

**If you use the Tasks plugin**, run **Settings > Task identifier > Repair tasks** once after updating. It fixes the lines already affected.

## [0.0.39] - 2026-12-30

### Added

- New "Performance" view, opened from the plugin's ribbon icon or with the "Open performance" command. For each month: average per day and per full week, the most interrupted task (most sessions under 15 minutes), the longest session, and every day with its start, end, total and untracked time. Click a day to see its gaps. Days at least 25% above your average are marked. Today is left out until it's over.

### Changed

- **The Dashboard now goes by month instead of the last 30 days.** It opens on the current month, so its totals start from zero on the 1st; use the arrows for earlier months. A month with no sessions offers a button to the closest earlier one that has them.
- **Dates now follow the plugin's language, not your system's.** With Obsidian in Spanish they're in Spanish; in any other language, in English, like the rest of the plugin. In English, the month goes first only if your system writes it that way ("Nov 6, 2026"); otherwise the day does ("6 Nov 2026"). The 12- or 24-hour clock still follows your system, and exported files don't change.
- Dashboard: its content now has a maximum width, the same as the Performance view.
- On phones, the Dashboard's last rows are no longer hidden behind Obsidian's bottom bar, and its "Show more" links are easier to tap.

## [0.0.38] - 2026-12-02

- Fix: duplicated time-tracking button on tasks containing long HTML markup in Live Preview (#6). Thanks to @alladjex for the report.

## [0.0.37] - 2026-11-20

### Added

- Settings, Tracking folders: choose the folders where the play button shows on tasks (subfolders included); leave it empty to keep it in the whole vault. Outside them, notes only show the task being tracked, and the "Start tracking on current task" command doesn't start; the History panel's play button works for any task. Renaming or moving a listed folder updates it, and a deleted one stays listed as "Folder not found" until you remove it.
- Project by folder: in Settings > Clients & projects, a project can have a folder (optional). The folder field suggests every folder of the vault except the ones another project already uses; if you pick one outside your Tracking folders, a warning offers "Add to Tracking folders", which adds it and links it in one step. Tasks in notes inside that folder, at any depth, get that project automatically, also in the past history and in exports; with nested folders, the deepest one wins. Their project can't be changed by hand in Edit task, which shows it with a lock and "(Set by folder)"; the client stays free. A project set by hand on a task in that folder isn't lost: it comes back if you remove the folder link. Before linking a folder that changes the project of some tasks, a dialog tells you how many and how much time. Renaming or moving the folder updates the link; if it's deleted, the project shows "Folder not found" with "Re-link" and "Remove link". Moving a note into another project's folder shows a notice like "3 tasks now belong to Project B."
- Edit task: a "Note" line shows where the task is now, with the project folder highlighted. On phones, a path with three or more folder levels is shortened to its first folder, the project folder and the note name, with a "Show full path" button. Projects tied to a folder are listed at the end of the Project list, below a separator, with a lock and their folder; they can't be picked. The search filters them too.
- Export: a fixed reminder that importing the same dates again may create duplicates on most platforms. It replaces the Clockify-only "Avoid duplicates" note.
- Settings, Clients & projects: a project is added with just its name and an optional folder. The banner about using your platform's exact names is gone; that advice is now in the Clockify "Include Project" and "Include Client" descriptions.

### Changed

- History cards: the menu button (three dots) now uses the theme's text color instead of a faded one, so it's easier to see. On hover it still shows the usual highlight.
- Settings are reorganized: Task identifier and History panel settings stay on the main page, and Clients & projects and Export each open in their own page. Obsidian's settings search still finds every setting and takes you to it. On Obsidian versions before 1.13, settings stay on a single page as before. In English, the History panel setting is now called "Location".

## [0.0.36] - 2026-11-09

### Fixed

- Edit task: with some themes (for example Primary), the Client and Project lists opened away from their button, at the bottom right of the dialog, and the dialog scrolled to show them. They now open right below their button (or above it when there isn't room), with any theme. This came from a change in 0.0.35.

## [0.0.35] - 2026-11-08

### Added

- Clients are now their own list, and each task has its own client and its own project. Settings has two lists, "Clients" and "Projects" (the section is now called "Clients & projects"), each with "One by one" and "Paste list" tabs, a count next to its title, and a pencil button to rename each row. The same project can be used for several clients without repeating it, and a task can have a client without a project.
- Edit task: a Client selector above the Project selector, both searchable and with a "No client" / "No project" option. List rows are one line.
- History: the Filter button has two tabs, Client and Project, each with its search box and a "No client" / "No project" row. Both filters combine with each other, with search and with the date range. Each active filter is a chip with its icon (person for a client, briefcase for a project); remove it with its × or by pressing its row again. A dot on a tab shows that it has a filter on. Deleting a filtered client or project removes its filter, and a renamed one shows its new name right away.
- History, Results view: with no date range, the place of the date chip shows where your history starts, for example "Since Mar 3, 2025".
- Exports: the Toggl and Clockify export dialog warns, for the chosen range, about tasks with a client but no project (those sessions are imported without a client), about a project used with several clients (it becomes several projects with the same name), and, in Clockify, when "Include Client" is on without "Include Project".
- Dashboard: the header shows the first and last day of the 30-day window.

### Changed

- **Update Task Time Tracker on all your devices.** Clients are now stored differently, and a device still on version 0.0.33 or earlier would remove the clients list and each task's client the next time it saves. If that happens, the plugin warns you and recovers the clients from your projects; client changes made in between are lost. If you keep a device on 0.0.34 while using 0.0.35 on another, assigning a project to a task from the 0.0.34 device leaves that task without a client.
- Your existing data is converted automatically: every task keeps its project and its client. Projects with the same name become one, and names that differ only in capital letters or spaces are merged (the spelling with more tasks wins). A notice lists the merged names, and a copy of the previous data is saved in the plugin's folder first.
- History, Results view: removing the last filter (its ×, pressing its row again in the Filter button, or "Remove filters") no longer sends you back to Day or Week. You stay in Results, now showing your whole history; use the back arrow to return. In 0.0.34, removing the last filter (project, search or date range) left the Results view.
- History cards show the client before the project, the same order as everywhere else.
- Settings, Paste list: one name per line (the `Project; Client` format is gone). New names are added and names already in the list (or repeated in the paste) are skipped, instead of rejecting the whole list on the first repeat. A message says how many were added and lists every name skipped. Names are unique within each list, ignoring capital letters and extra spaces.
- Settings: the delete confirmation says how many tasks the client or project is assigned to, and that they will be left without it.
- Clockify: "Include Project" and "Include Client" are now on by default (only for setups that never changed them), and their help text explains what each column adds and what happens if you turn it off. Turning "Include Project" off turns "Include Client" off too, in the export dialog and in Settings; turning it back on leaves "Include Client" as it is.
- Dashboard "By client" and the Client column of every export now use each task's own client.
- On phones and tablets, the Client and Project lists (and the History filter) open with the full list visible: the keyboard only opens when you tap the search box. On desktop the search box still gets the focus right away.

### Fixed

- History: deleting a task from one of its cards (in week or range views, where a task shows once per day) opened the confirmation on every card of that task. It now opens only on the card you used.
- Edit task: typing in the Project search box could send the focus to the tt-id copy button.
- Export dialog on phones: a two-line "email is required" or "invalid email" message under the Toggl or Clockify email no longer overlaps the option below it.
- Dashboard: the "No project" / "No client" rows no longer count as one more project or client.
- Settings: the duplicate-name error goes away as soon as you edit the field.
- Settings: opening the plugin's settings no longer logs a "duplicate setting key" error in the developer console.

## [0.0.34] - 2026-10-12

### Added

- Edit task: when a task's source note can't be found, the modal now shows the full task line (open checkbox, saved text with its dates, priorities, tags and links, and its `tt-id`) with a "Copy task" button. Paste it into any note to recover the task and keep tracking it.
- Data compatibility between versions: data written by a newer version of Task Time Tracker (for example, from another device synced with Obsidian Sync) is now kept intact when this version saves, instead of being dropped. The data now carries a format mark so each version can tell whether the data comes from a newer one.
- Heads-up, shown once per device after updating: the next version changes how data is stored, so update Task Time Tracker on all your devices before then.
- If your data comes from a newer version of Task Time Tracker, the plugin says so and asks you to update it on that device. Until you do, exporting and editing projects and clients are disabled on that device (an export would come out incomplete): the export dialog and Settings show why. Tracking and editing sessions keep working.

### Changed

- Opening Obsidian never saves the plugin's data; it is only written when you change something.
- Edit task: the modal is now wider on desktop (640 px, still capped on narrow windows), with or without a source note. On phones it stays full screen.

## [0.0.33] - 2026-10-05

### Added

- History: a new task search (magnifier icon in the panel header) finds tasks by name or by `tt-id`, suggesting matches as you type. Suggestions and results always come from your entire history, regardless of the active project filter or date range. Picking a suggestion shows all of that task's sessions, including ones saved under an older name. Pressing Enter without picking one searches the typed text anywhere in a task's name.
- Results view: it can now be opened straight from a search, from a date range, or from a new "View full history" action shown when a project is filtered in Day/Week. That action opens Results with only that project, over the whole history.
- Results view: every active filter (project, search text, date range) shows as its own chip, each removable with its own ×, and they combine with each other. Removing the date chip widens the view to the whole history, keeping the other filters.
- History: dedicated empty states when a text search finds nothing, with one message per filter combination, and a "Searching…" indicator while the first results load.

### Changed

- Results view: days are now listed newest first (previously oldest first), and "Load more" brings in older days.
- Results view: pagination now loads whole days until there are at least 30 task cards per page, instead of a fixed 180-day window, so a sparse search or range always shows real results on the first page. A counter next to the back arrow shows how many entries were found.
- Results view: the "Back" button is now just an arrow icon (still labelled "Back" for screen readers and on hover), leaving room for the entries counter on narrow screens. It now returns to the exact day or week you came from, instead of always going to today.
- Resuming tracking from the panel now saves the task's current text from its note, so a task renamed in its note becomes searchable under its new name right away.

### Fixed

- Results view: "Load more" no longer jumps back to the top of the panel; it keeps your scroll position.

## [0.0.32] - 2026-09-24

### Fixed

- Task detection: tasks written inside a callout weren't recognized as trackable — creating one there never assigned a `tt-id`, and moving an already-tracked task into a callout stopped it from being trackable further. The task-line pattern now tolerates the callout's `>` prefix (including nested callouts), in detection, in starting/continuing tracking, and in auto-stop when the task is marked done. As a side effect, this also enables tracking for tasks inside simple quotes, which share the same `>` prefix.
- History: tasks whose source note was deleted showed "Task not found" instead of the task's own name. The card and the "Edit task" dialog now show the task's real name, with an explicit "Note not found" message and a red icon on the card.

### Added

- History: each task card now has a play/stop control to resume or stop tracking directly from the panel, without opening the source note. Hidden on hover on desktop, always visible on touch. Tasks marked done in their note no longer offer this control, and instead show a "completed" status icon on the card.
- History: a task actively tracking now shows a small pulsing dot + arrow (↗) on any other day/view where it also has sessions, instead of the full accent styling — clicking it (or the status bar) jumps to today's view. The status bar now always jumps to today's view when clicked, whether or not tracking is active.

## [0.0.31] - 2026-09-07

### Fixed

- Multi-device sync: with Obsidian Sync (or any other sync between devices), a plugin instance left open on one device could still be holding a stale in-memory copy of `data.json` and overwrite time entries synced in from another device the moment it made its own next change. Entry, project, assignment, and settings changes are now applied by reloading the latest persisted state right before each write instead of saving the in-memory snapshot directly, and state is also reloaded when Obsidian reports an external settings change. Fixes [#2](https://github.com/Mythanar/obsidian-task-time-tracker/pull/2) (thanks @chenyenchung).

## [0.0.30] - 2026-09-04

### Added

- History: a new "Dashboard" view (opened from its own ribbon icon) shows time totals for the last 30 days, grouped by project, client, day, and task — each sorted by total time, except by day, which is chronological (most recent first). Projects/clients without an assignment group under "No project"/"No client". A prominent total for the whole 30-day window sits next to the "Dashboard" title. Day and task blocks show the top 5 by default, with a "Show all" link loading 50 more at a time. Two empty states: no tracked time at all, or none in the last 30 days (with the date of the last session, if any, and a link to History). If a task's source note was deleted, its name still shows (in italics) instead of an error.
- Settings: a "Reparar tareas" button (under "¿Usas el plugin Tasks?") reviews your entire vault and fixes any tt-id left in the wrong position by an earlier version of the plugin — safe to run repeatedly, only touches the identifier's position, and reports how many tasks were reviewed and fixed.

### Fixed

- Task linking: the tt-id identifier could end up inserted after existing Tasks plugin metadata (dates, priority, recurrence, id, depends-on) on the same line, which broke Tasks' own recognition of those fields in its queries. Now always inserted before any Tasks metadata already present on the line, both when tracking starts and when it stops (covers editing the task while tracking is active). Already-correct lines are left untouched.

## [0.0.29] - 2026-08-28

### Added

- History panel: a new date-picker popover (calendar icon in the header) opens a full month grid to jump straight to any day or week, instead of only stepping one at a time with the arrows — click a day, click a week number, or click a second day to select an arbitrary range. Selecting a range opens a new "Results" view: sessions grouped by day, with empty days omitted entirely (a list, not a calendar), and a "Load more" button once the range covers more than 180 days. Combines with the existing project filter the same way Day/Week already do.
- Settings: a new "Clockify" section — a warning-styled banner (info icon, the theme's warning color, not the error color used for a genuinely invalid email) noting that importing time entries into Clockify needs a paid plan or trial, an email field (same validation as Toggl's), and independent "Include Project"/"Include Client" toggles (both off by default).
- `ClockifyCsvAdapter.ts`: generates a CSV with the columns Clockify's Timesheets importer expects (Email, Description, Start date, Start time, Duration always; Project and Client each only when its own toggle is on). Date, time (24h) and duration (`HH:mm`) always use fixed formats, independent of any setting. Neither Project nor Client is required by Clockify's importer, so a session missing either never blocks the export.
- Export modal: "Clockify CSV" is now a third format option, alongside "Generic CSV" and "Toggl CSV" — blocked without a valid email like the Toggl option. This completes the Clockify export flow end to end. Its informational messages are grouped into three sections, each with its own heading, separated by a divider: the "Include Project"/"Include Client" toggles (same source of truth as Settings > Clockify), "Date format" (discreet note on which option to pick in Clockify's own import dialog, since the CSV always uses `YYYY-MM-DD`), and "Avoid duplicates in Clockify" (warning-styled, since it's the modal's one real risk — importing sessions already in Clockify creates duplicate entries, and it doesn't merge or warn you).
- "Edit task" dialog: now shows the task's `tt-id` — the same identifier used in exported CSVs — as a small line under the note name, with a button to copy it to the clipboard.

### Changed

- History panel: reworked header and task-card layout for readability. Header condensed from three rows into one (Day/Week toggle, Today, date navigation, and the calendar/project-filter icons all together); added a subtitle under the panel title ("N tasks · M sessions" in Day view, "N tasks · M days with activity" in Week/Results) and a "Range total" label above the corner total. In Week/Results, each day's tasks now sit inside a single grouped container (rounded border, shared background, thin dividers between tasks) instead of separate cards with gaps between them, under a title + connector line + day-total heading. Task cards: titles now wrap to two lines before truncating (previously cut off at one), the note/kebab/project icons got explicit sizing (they were silently falling back to Obsidian's larger default), and clicking anywhere on a card (not just a small toggle) expands or collapses its sessions, with a hover highlight on desktop.
- History panel: the header's date navigation row now adapts to the panel's real width (a container query, not the window's) instead of just wrapping — the calendar and project-filter icons always stay grouped together, anchored to the right edge, whether the panel is a narrow docked sidebar or a wide central tab. The standalone "Today" button is removed from the header — it was redundant with the one already in the calendar popover's footer, which is now the single entry point back to today's view.
- Date-picker popover: removed the "Clear" button from the footer — it did exactly what "Today" already does (jump back to today's day view). "Today" is now the only reset action.

### Fixed

- Export modal: the title was rendered as its own heading inside the modal body, one line below the close (X) button instead of aligned with it. Now uses the modal's native title (same fix already applied to the "Edit task" dialog) — affects all three export formats equally, since the title doesn't depend on which one is selected.
- "Edit task" dialog: on narrow (mobile) screens, the project dropdown could overflow the dialog's width, causing horizontal scrolling and cutting off long project names.
- History panel: at panel widths roughly between 400 and 550px, the date arrows/label in the header could visually overlap the Day/Week toggle instead of adapting to the available space.
- History panel: the calendar popover could misbehave right after picking a day, week, or range from it — reopening it, or clicking the calendar icon again to close it, would sometimes do nothing, because the header rebuilds that icon on every change and the popover kept watching the old one.
- History panel: reopening the calendar while a week or a custom range was already the active view now highlights that whole range again in the grid, instead of showing only its first day as selected.
- Results view: the "Remove filters" button (previously "Remove filter") now also clears an active project filter, not just the date range, when a range comes up empty.
- "Edit task" dialog: editing a session's date could silently accept an out-of-range day (e.g. day 88) and save it as a completely different, unintended date instead of rejecting it. The date fields are now validated against the real number of days in the given month/year, and "Save" is disabled with an inline error if either date is invalid.

## [0.0.28] - 2026-08-21

### Added

- Toggl CSV export: an optional "Include Project & Client" toggle (off by default) — available in Settings > Toggl and in the export modal (shown only when "Toggl CSV" is selected), same setting either way. When on, the export adds two columns, Project and Client, using the project assigned to each task (Settings > Projects & clients). Empty for tasks without a project, or for projects without a client.

### Fixed

- Toggl CSV export now always uses the date and time format required by Toggl's importer (`YYYY-MM-DD`, 24-hour time), regardless of previous settings. The "Date format" and "Time format" selectors under Settings > Toggl are removed — Toggl's importer doesn't allow any other format, so they were never actually optional.

## [0.0.27] - 2026-08-18

### Added

- Settings: a new "Projects & clients" section lets you maintain a list of projects (with an optional client) — add them one by one or paste a whole list at once (`Project; Client` per line). This is the foundation for future export adapters (e.g. Clockify) that expect `Project`/`Client` columns, which aren't wired up yet.
- History panel: each task's card is now read-only with three independent, clickable zones — an icon to open the source note, a "⋮" menu (Edit / Delete), and the sessions line, which expands or collapses a read-only detail. Clicking anywhere else on the card no longer does anything.
- A new "Edit task" dialog (opened from the "⋮" menu) is now the only place to reassign a task's project/client (applied live, no Save button), edit a session's date/time, or delete a session — it lists the task's entire session history, not just what's currently visible in the panel. Deleting the whole task also moved here, into the "⋮" menu.
- History panel: a new "Filter" button in the header lets you filter the task list by a single project — pick one from a searchable list (each entry shows the project name and its client, if any), or clear it with the small "x" next to the button once a filter is active. The filter never persists between sessions; it resets every time you reopen Obsidian.
- Generic CSV export: two new columns, Project and Client, right after Task — the project assigned to each task (Settings > Projects & clients), if any. Empty for tasks without a project, or for projects without a client. The Toggl CSV format isn't affected.

### Fixed

- History panel: the "N sessions · total" summary on an actively-tracked task's card now updates live instead of only on the next external refresh (opening/closing the panel, editing a session, stopping tracking, etc.). Below one minute it ticks every second (e.g. "3s", "9s"), same pace as the card's stop-button counter; from one minute onward it switches to the compact "Xh Ym" format, redrawing only when the displayed minute changes.
- History panel: editing a session, or confirming its deletion, no longer shows a stray warning-colored border around the form — leftover debug styling from an earlier change.
- History panel: tasks with a session recorded on the current day could briefly show as "Task not found" right after a cold start of Obsidian, until you expanded that task's card. Fixed a race condition where the panel's first render could run before an already-open note had finished loading its content into the editor.
- Generic CSV export: column headers were hardcoded in Spanish, regardless of Obsidian's language setting. Now they follow Obsidian's language, same as the rest of the plugin's interface (the Toggl CSV format was never affected).

## [0.0.26] - 2026-08-13

### Added

**Time tracking**
- Start and stop time tracking on any task (checkbox) in your notes, compatible with common formats: `- [ ]`, `* [ ]`, `+ [ ]`, and numbered lists, nested or not.
- An icon next to each task lets you start tracking with one click; if the task already has recorded time, its accumulated total is shown. While tracking is active, the icon switches to "stop", a pulsing dot appears, and the counter updates live. Completed tasks with recorded time show a checkmark. The badge's colors adapt to your theme's accent color.
- Only one tracking session can be active at a time: starting a new one automatically closes the previous one without losing that time.
- Tasks marked as done or cancelled can't be tracked; if one had active tracking, it stops automatically when closed.
- The Obsidian status bar always shows the active task and elapsed time (or "No active tracking" if none) — click it to open the History panel.
- If you close Obsidian with tracking active, reopening it asks whether to close that session or keep it running — it's never lost or silently discarded.

**Task linking**
- Each tracked task gets a short, unique identifier stored inline with the task text (`[tt-id:: ...]` format, compatible with Dataview queries if you use it).
- The link between a task and its time history is preserved even if you edit the task text; if you delete it, the history isn't lost — it's shown as "Task not found".
- If you use Dataview, a new "Task id format" setting lets you tone down or fully hide how the `tt-id` field looks in its rendered view (Reading mode / Live Preview) — purely visual, your Dataview queries on `tt-id` keep working exactly the same. Defaults to a toned-down look on a fresh install.

**History**
- A panel with one card per task: recorded sessions (oldest first), a compact total, and a note icon that opens the source note directly. Tap or click anywhere on a card's header to expand or collapse its sessions. The active task's card shows a stop button with a live counter, matching the style of the inline badge, and is highlighted with a subtle tint of your theme's accent color; its session details use a monospaced font for easier scanning.
- The panel title shows the total tracked time for whichever range (day or week) is currently visible.
- Day and week navigation with a single Day/Week toggle and a compact date label (e.g. "Wed, 12 Aug 2026"), plus a "Today" button that always jumps back to today's day view, even from the week view.
- Editing and deleting individual sessions, with a live preview of the calculated duration and a warning if two sessions overlap in time.
- Sessions spanning more than one calendar day show a "+N" badge with the end date, so you don't have to work it out by hand.
- Deleting a task's entire history at once.
- The panel can be placed as a sidebar or a central tab, your choice (Settings).
- Touch-friendly on mobile: no control relies on hover to become visible or usable, and tap targets are sized accordingly.

**Export**
- Export a date range to a generic CSV file, ready to open in any spreadsheet app.
- Also export in a CSV format built specifically for Toggl's native importer (the plugin never connects to the internet or calls any external API: you generate the file and upload it yourself, wherever you like).
- An "Export all" button in Settings to get your full history in one click.
- Configurable export destination folder, created automatically if it doesn't exist.

**Privacy and offline use**
- Your entire time-tracking history is stored locally in your vault. The plugin never connects to any external service, at any point — it works fully offline.

**Language**
- Available in English and Spanish, based on your Obsidian language setting.

### Fixed

- Starting tracking on a task while its note was open in more than one pane at once (a split view, or Edit and Reading mode side by side) could momentarily show it as "Task not found" in the History panel, even though the tracked time was correct.
- A "Task not found" card no longer leaves an empty gap where its note icon would be; it now shows a distinct icon and, if clicked, a short notice explaining the source note couldn't be found.
- Clicking a collapsed task card in the exact spot where its (hidden) delete button would appear once expanded no longer opens the delete confirmation by mistake — that area is now only clickable once the button is actually visible.

## [0.0.1] - 2026-08-08

### Added

- Phase 0 — initial plugin scaffold (based on obsidian-sample-plugin) with the folder structure from the roadmap.