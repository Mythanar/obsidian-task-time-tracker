// core/MonthNavigation.ts
// Month navigation shared by the Dashboard and the Performance view: which
// month is shown, how far the arrows go, and where the empty state's
// button leads. A session belongs to the month it started in. Each view
// passes only the sessions it counts, so "has sessions" always means what
// that view would show.

import { TimeEntry } from "../types";
import { addMonths, startOfMonth } from "./dates";

export interface MonthPosition {
	month: number;
	// First month with sessions (or the current one, if there are none).
	first: number;
	current: number;
}

export class MonthCursor {
	// null = the current month, whichever it is: the view moves on by
	// itself when the month changes. A past month stays put.
	private selected: number | null = null;

	select(month: number, now: number): void {
		this.selected = month >= startOfMonth(now) ? null : month;
	}

	// Clamped on every read, not when selecting: sessions can be deleted
	// (or arrive by sync) while a month is on screen.
	resolve(entries: TimeEntry[], now: number): MonthPosition {
		const current = startOfMonth(now);
		const earliest = entries.reduce((min, entry) => Math.min(min, entry.start), current);
		const first = startOfMonth(earliest);
		const month = Math.min(Math.max(this.selected ?? current, first), current);
		return { month, first, current };
	}
}

export function entriesInMonth<T extends TimeEntry>(entries: T[], month: number): T[] {
	const next = addMonths(month, 1);
	return entries.filter((entry) => entry.start >= month && entry.start < next);
}

// Start of the latest session before that month, or null.
export function lastStartBefore(entries: TimeEntry[], month: number): number | null {
	return entries.reduce<number | null>(
		(latest, { start }) => (start < month && (latest === null || start > latest) ? start : latest),
		null,
	);
}
