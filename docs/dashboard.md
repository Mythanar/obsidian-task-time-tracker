# Dashboard

A dedicated view for a no-filter overview of one month — opened from the plugin's icon in the ribbon, with the month's total right next to its title and the number of sessions below it.

It opens on the current month. Use the arrows to go back as far as the first month with sessions, whatever range the History panel shows. A session that runs from one month into the next counts in the month it started. If a month has no sessions, a button takes you to the closest earlier month that does.

<img src="images/dashboard-ribbon-30.png" alt="Dashboard icon in the ribbon" width="180" style="border-radius:12px;margin:2rem 0;">

Four blocks share the same row format as the rest of the plugin (name + total time in `HH:MM:SS` + number of sessions):

- **By project** and **by client** — ranked by total time, with a "No project"/"No client" row for anything not assigned.
- **By day** — chronological (most recent first), not ranked, since it's a timeline rather than a leaderboard.
- **By task** — ranked by total time; if a task's source note was deleted, its name still shows (in italics on its History card, upright in Edit task) instead of a generic error, with an explicit "Note not found" and a red icon so it's easy to spot.

Day and task blocks show the top 5 by default, with a "Show all" link loading 50 more at a time. There's no range picker or extra filters, since the four blocks already break the same data down by project, client, day, and task.

<img src="images/dashboard-35.png" alt="Dashboard panel" width="515" style="border-radius:12px;margin:2rem 0;">

---

[← Documentation index](README.md) · [Next: Performance →](performance.md)
