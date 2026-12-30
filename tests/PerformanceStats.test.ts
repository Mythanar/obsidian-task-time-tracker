// tests/PerformanceStats.test.ts
// Calculations of the Performance view (see src/core/PerformanceStats.ts).
// December 2026: the 1st is a Tuesday, so its full weeks are 7-13, 14-20
// and 21-27.

import assert from "node:assert/strict";
import process from "node:process";
import { describe, it } from "node:test";
import { computeMonthStats, finishedDayEntries, mergeSpans } from "../src/core/PerformanceStats";
import { TimeEntry } from "../src/types";

process.env.TZ = "Europe/Madrid";

const MIN = 60000;
const HOUR = 60 * MIN;
const DEC = new Date(2026, 11, 1).getTime();
const NOV = new Date(2026, 10, 1).getTime();
const at = (m: number, d: number, h: number, min = 0): number => new Date(2026, m - 1, d, h, min).getTime();
const NOW = at(12, 30, 12);

let nextId = 0;
function entry(start: number, end: number | null, taskId = "a"): TimeEntry {
	return { id: String(nextId++), taskId, taskText: taskId, filePath: "x.md", start, end };
}
// One session of `hours` starting at 9:00 on a December day.
const day = (d: number, hours: number, taskId = "a"): TimeEntry => entry(at(12, d, 9), at(12, d, 9) + hours * HOUR, taskId);

describe("finished days only", () => {
	it("leaves today out of everything", () => {
		const stats = computeMonthStats([day(29, 2), entry(at(12, 30, 8), at(12, 30, 11, 30), "b"), entry(at(12, 30, 11, 50), at(12, 30, 11, 55), "b")], DEC, NOW);
		assert.equal(stats.days.length, 1);
		assert.equal(stats.sessionCount, 1);
		assert.equal(stats.dailyAverageMs, 2 * HOUR);
		assert.equal(stats.mostInterrupted, null);
		assert.equal(stats.longest?.taskId, "a");
	});

	it("brings today in once the day changes", () => {
		const entries = [day(30, 2)];
		assert.equal(computeMonthStats(entries, DEC, NOW).days.length, 0);
		assert.equal(computeMonthStats(entries, DEC, at(12, 31, 0)).days.length, 1);
	});

	it("leaves out an earlier day with a running session until it ends", () => {
		const running = entry(at(12, 29, 22), null);
		const entries = [day(28, 2), day(29, 4), running];
		assert.deepEqual(computeMonthStats(entries, DEC, NOW).days.map((d) => d.dayStart), [at(12, 28, 0)]);
		running.end = at(12, 30, 1);
		const stats = computeMonthStats(entries, DEC, NOW);
		assert.equal(stats.days.length, 2);
		assert.equal(stats.days[0]?.totalMs, 7 * HOUR);
	});

	it("doesn't let a session running today hide other days", () => {
		assert.equal(finishedDayEntries([day(29, 1), entry(at(12, 30, 11), null)], NOW).length, 1);
	});

	it("returns empty stats with no finished days", () => {
		assert.deepEqual(computeMonthStats([], DEC, NOW), {
			days: [],
			sessionCount: 0,
			dailyAverageMs: null,
			weeklyAverageMs: null,
			weekCount: 0,
			mostInterrupted: null,
			longest: null,
		});
	});
});

describe("month and day of a session", () => {
	it("counts a session across two months in the month it started", () => {
		const entries = [entry(at(11, 30, 23), at(12, 1, 2))];
		assert.equal(computeMonthStats(entries, NOV, NOW).days[0]?.totalMs, 3 * HOUR);
		assert.equal(computeMonthStats(entries, DEC, NOW).days.length, 0);
	});

	it("counts a session past midnight on the day it started", () => {
		const stats = computeMonthStats([entry(at(12, 9, 22), at(12, 10, 1)), day(10, 1)], DEC, NOW);
		assert.deepEqual(stats.days.map((d) => d.totalMs), [HOUR, 3 * HOUR]);
		assert.equal(stats.days[1]?.end, at(12, 10, 1));
	});

	it("lists the most recent day first", () => {
		const stats = computeMonthStats([day(3, 1), day(20, 1), day(9, 1)], DEC, NOW);
		assert.deepEqual(stats.days.map((d) => new Date(d.dayStart).getDate()), [20, 9, 3]);
	});
});

describe("averages", () => {
	it("divides by days with sessions, not by calendar days", () => {
		assert.equal(computeMonthStats([day(1, 2), day(20, 4)], DEC, NOW).dailyAverageMs, 3 * HOUR);
	});

	it("only averages weeks that lie inside the month and have sessions", () => {
		// 1st: week from November. 28-29: week into January. 14-20: empty.
		const stats = computeMonthStats([day(1, 8), day(7, 2), day(13, 2), day(22, 6), day(28, 8), day(29, 8)], DEC, NOW);
		assert.equal(stats.weekCount, 2);
		assert.equal(stats.weeklyAverageMs, 5 * HOUR);
	});

	it("leaves out the week in progress, and counts it from the next Monday", () => {
		const entries = [day(7, 2), day(14, 4)];
		assert.equal(computeMonthStats(entries, DEC, at(12, 20, 23)).weekCount, 1);
		assert.equal(computeMonthStats(entries, DEC, at(12, 21, 0)).weekCount, 2);
	});

	it("leaves out a week with a session still running", () => {
		const stats = computeMonthStats([day(7, 2), entry(at(12, 13, 23), null)], DEC, at(12, 14, 1));
		assert.equal(stats.weekCount, 0);
		assert.equal(stats.weeklyAverageMs, null);
	});
});

describe("mark over the average", () => {
	it("marks from exactly 25 %", () => {
		// Average 4 h: 5 h is exactly +25 %.
		const stats = computeMonthStats([day(1, 3), day(2, 4), day(3, 5)], DEC, NOW);
		assert.deepEqual(stats.days.map((d) => d.overAveragePct), [25, null, null]);
	});

	it("doesn't mark a day that only reaches 25 % by rounding", () => {
		const base = [day(1, 3), day(2, 4)];
		const almost = entry(at(12, 3, 9), at(12, 3, 9) + 5 * HOUR - MIN);
		assert.equal(computeMonthStats([...base, almost], DEC, NOW).days[0]?.overAveragePct, null);
	});

	it("never marks the only day", () => {
		assert.equal(computeMonthStats([day(1, 12)], DEC, NOW).days[0]?.overAveragePct, null);
	});
});

describe("gaps", () => {
	it("reports every gap, however short", () => {
		const stats = computeMonthStats(
			[entry(at(12, 9, 9), at(12, 9, 10)), entry(at(12, 9, 10, 1), at(12, 9, 11)), entry(at(12, 9, 14), at(12, 9, 15))],
			DEC,
			NOW,
		);
		const result = stats.days[0];
		assert.deepEqual(result?.gaps, [
			{ start: at(12, 9, 10), end: at(12, 9, 10, 1) },
			{ start: at(12, 9, 11), end: at(12, 9, 14) },
		]);
		assert.equal(result?.untrackedMs, 3 * HOUR + MIN);
	});

	it("has none with a single session", () => {
		const result = computeMonthStats([day(9, 3)], DEC, NOW).days[0];
		assert.deepEqual(result?.gaps, []);
		assert.equal(result?.untrackedMs, 0);
		assert.equal(result?.segments.length, 1);
	});

	it("sums overlapping sessions but merges them for the gaps", () => {
		const stats = computeMonthStats(
			[
				entry(at(12, 9, 9), at(12, 9, 12)),
				// Inside the first one, and ending before it.
				entry(at(12, 9, 10), at(12, 9, 11), "b"),
				entry(at(12, 9, 13), at(12, 9, 14)),
			],
			DEC,
			NOW,
		);
		const result = stats.days[0];
		assert.equal(result?.totalMs, 5 * HOUR);
		assert.deepEqual(result?.gaps, [{ start: at(12, 9, 12), end: at(12, 9, 13) }]);
		assert.equal(result?.end, at(12, 9, 14));
	});

	it("doesn't report a gap between touching sessions, nor change its input", () => {
		const spans = [{ start: 5, end: 9 }, { start: 1, end: 5 }];
		assert.deepEqual(mergeSpans(spans), [{ start: 1, end: 9 }]);
		assert.deepEqual(spans, [{ start: 5, end: 9 }, { start: 1, end: 5 }]);
	});
});

describe("highlighted tasks", () => {
	const short = (d: number, h: number, taskId: string, minutes = 10): TimeEntry =>
		entry(at(12, d, h), at(12, d, h) + minutes * MIN, taskId);

	it("counts only sessions under 15 minutes", () => {
		const stats = computeMonthStats([short(1, 9, "a", 15), short(1, 10, "a", 15), short(1, 11, "b", 14)], DEC, NOW);
		assert.deepEqual(stats.mostInterrupted, { taskId: "b", count: 1 });
	});

	it("breaks a tie by the most recent short session", () => {
		const stats = computeMonthStats([short(9, 9, "b"), short(1, 9, "a"), short(1, 10, "b"), short(8, 9, "a")], DEC, NOW);
		assert.deepEqual(stats.mostInterrupted, { taskId: "b", count: 2 });
	});

	it("picks the longest session, the most recent on a tie", () => {
		assert.equal(computeMonthStats([day(1, 2, "a"), day(3, 3, "b"), day(2, 3, "c")], DEC, NOW).longest?.taskId, "b");
	});
});
