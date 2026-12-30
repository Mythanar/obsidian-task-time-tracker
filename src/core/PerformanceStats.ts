// core/PerformanceStats.ts
// Pure calculations behind the Performance view. No Obsidian imports and
// `now` always comes in as a parameter, so everything here is testable.
//
// Today is left out completely, and so is any earlier day that still has
// a session running: only finished days are reported.

import { TimeEntry } from "../types";
import { addDays, addMonths, startOfDay, startOfWeek } from "./dates";

export type ClosedEntry = TimeEntry & { end: number };

export const SHORT_SESSION_MS = 15 * 60 * 1000;

export interface TimeSpan {
	start: number;
	end: number;
}

export interface DayStats {
	dayStart: number;
	start: number;
	// Latest end of the day's sessions; can fall on a later date.
	end: number;
	// Plain sum of the sessions, overlaps included, same as the Dashboard
	// and the History panel.
	totalMs: number;
	untrackedMs: number;
	sessionCount: number;
	// Sessions with overlaps merged, and the gaps between them.
	segments: TimeSpan[];
	gaps: TimeSpan[];
	// Whole percentage above the daily average, only from 25 % up.
	overAveragePct: number | null;
}

export interface MonthStats {
	// Most recent first.
	days: DayStats[];
	sessionCount: number;
	dailyAverageMs: number | null;
	weeklyAverageMs: number | null;
	weekCount: number;
	mostInterrupted: { taskId: string; count: number } | null;
	longest: ClosedEntry | null;
}

function openDays(entries: TimeEntry[]): Set<number> {
	return new Set(entries.filter((entry) => entry.end === null).map((entry) => startOfDay(entry.start)));
}

// The sessions the view works with, over the whole history: its month
// navigation and empty states must be based on these too.
export function finishedDayEntries(entries: TimeEntry[], now: number): ClosedEntry[] {
	const today = startOfDay(now);
	const open = openDays(entries);
	return entries.filter(
		(entry): entry is ClosedEntry => entry.end !== null && entry.start < today && !open.has(startOfDay(entry.start)),
	);
}

// Overlapping (or touching) sessions become one span, so the gaps between
// spans are never negative nor counted twice.
export function mergeSpans(spans: TimeSpan[]): TimeSpan[] {
	const merged: TimeSpan[] = [];
	for (const span of [...spans].sort((a, b) => a.start - b.start)) {
		const last = merged[merged.length - 1];
		if (last && span.start <= last.end) last.end = Math.max(last.end, span.end);
		else merged.push({ start: span.start, end: span.end });
	}
	return merged;
}

function gapsBetween(segments: TimeSpan[]): TimeSpan[] {
	const gaps: TimeSpan[] = [];
	let previous: TimeSpan | null = null;
	for (const segment of segments) {
		if (previous) gaps.push({ start: previous.end, end: segment.start });
		previous = segment;
	}
	return gaps;
}

function sumSpans(spans: TimeSpan[]): number {
	return spans.reduce((sum, span) => sum + (span.end - span.start), 0);
}

function buildDay(dayStart: number, entries: ClosedEntry[]): DayStats {
	const segments = mergeSpans(entries);
	const gaps = gapsBetween(segments);
	return {
		dayStart,
		start: Math.min(...entries.map((entry) => entry.start)),
		end: Math.max(...entries.map((entry) => entry.end)),
		totalMs: sumSpans(entries),
		untrackedMs: sumSpans(gaps),
		sessionCount: entries.length,
		segments,
		gaps,
		overAveragePct: null,
	};
}

// Total of each week that lies entirely inside the month, is over, and
// has sessions. A week with a day still running is not over yet.
function weekTotals(days: DayStats[], monthStart: number, now: number, open: Set<number>): number[] {
	const nextMonth = addMonths(monthStart, 1);
	const today = startOfDay(now);
	const openWeeks = new Set([...open].map(startOfWeek));
	const totals = new Map<number, number>();
	for (const day of days) {
		const week = startOfWeek(day.dayStart);
		const weekEnd = addDays(week, 7);
		if (week < monthStart || weekEnd > nextMonth || weekEnd > today || openWeeks.has(week)) continue;
		totals.set(week, (totals.get(week) ?? 0) + day.totalMs);
	}
	return [...totals.values()];
}

// Most sessions under 15 minutes; on a tie, the most recent short one.
function findMostInterrupted(entries: ClosedEntry[]): { taskId: string; count: number } | null {
	const byTask = new Map<string, { count: number; latest: number }>();
	for (const entry of entries) {
		if (entry.end - entry.start >= SHORT_SESSION_MS) continue;
		const current = byTask.get(entry.taskId) ?? { count: 0, latest: 0 };
		byTask.set(entry.taskId, { count: current.count + 1, latest: Math.max(current.latest, entry.start) });
	}
	let best: { taskId: string; count: number; latest: number } | null = null;
	for (const [taskId, { count, latest }] of byTask) {
		if (!best || count > best.count || (count === best.count && latest > best.latest)) best = { taskId, count, latest };
	}
	return best && { taskId: best.taskId, count: best.count };
}

function findLongest(entries: ClosedEntry[]): ClosedEntry | null {
	let best: ClosedEntry | null = null;
	for (const entry of entries) {
		const diff = best ? entry.end - entry.start - (best.end - best.start) : 1;
		if (!best || diff > 0 || (diff === 0 && entry.start > best.start)) best = entry;
	}
	return best;
}

export function computeMonthStats(allEntries: TimeEntry[], monthStart: number, now: number): MonthStats {
	const nextMonth = addMonths(monthStart, 1);
	const entries = finishedDayEntries(allEntries, now).filter(
		(entry) => entry.start >= monthStart && entry.start < nextMonth,
	);

	const byDay = new Map<number, ClosedEntry[]>();
	for (const entry of entries) {
		const day = startOfDay(entry.start);
		const list = byDay.get(day);
		if (list) list.push(entry);
		else byDay.set(day, [entry]);
	}
	const days = [...byDay].map(([dayStart, list]) => buildDay(dayStart, list)).sort((a, b) => b.dayStart - a.dayStart);

	const totalMs = days.reduce((sum, day) => sum + day.totalMs, 0);
	for (const day of days) {
		// total >= 1.25 * average, in integers: a day at 24.6 % must not be
		// marked just because it rounds to 25.
		if (totalMs > 0 && day.totalMs * days.length * 4 >= totalMs * 5) {
			day.overAveragePct = Math.round(((day.totalMs * days.length) / totalMs - 1) * 100);
		}
	}

	const weeks = weekTotals(days, monthStart, now, openDays(allEntries));
	return {
		days,
		sessionCount: entries.length,
		dailyAverageMs: days.length > 0 ? totalMs / days.length : null,
		weeklyAverageMs: weeks.length > 0 ? weeks.reduce((sum, ms) => sum + ms, 0) / weeks.length : null,
		weekCount: weeks.length,
		mostInterrupted: findMostInterrupted(entries),
		longest: findLongest(entries),
	};
}
