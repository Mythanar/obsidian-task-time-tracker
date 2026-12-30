// tests/MonthNavigation.test.ts
// Month navigation of the Dashboard and Performance views (see
// src/core/MonthNavigation.ts).

import assert from "node:assert/strict";
import process from "node:process";
import { describe, it } from "node:test";
import { entriesInMonth, lastStartBefore, MonthCursor } from "../src/core/MonthNavigation";
import { TimeEntry } from "../src/types";

process.env.TZ = "Europe/Madrid";

const month = (y: number, m: number): number => new Date(y, m - 1, 1).getTime();
const at = (y: number, m: number, d: number, h = 9): number => new Date(y, m - 1, d, h).getTime();
const entry = (start: number, end = start + 3600000): TimeEntry => ({
	id: String(start),
	taskId: "a",
	taskText: "a",
	filePath: "x.md",
	start,
	end,
});
const NOW = at(2026, 12, 30);

describe("MonthCursor", () => {
	const entries = [entry(at(2026, 12, 2)), entry(at(2026, 9, 15))];

	it("opens on the current month, bounded by the first one with sessions", () => {
		assert.deepEqual(new MonthCursor().resolve(entries, NOW), {
			month: month(2026, 12),
			first: month(2026, 9),
			current: month(2026, 12),
		});
	});

	it("can stop on a month in between without sessions", () => {
		const cursor = new MonthCursor();
		cursor.select(month(2026, 10), NOW);
		assert.equal(cursor.resolve(entries, NOW).month, month(2026, 10));
		assert.deepEqual(entriesInMonth(entries, month(2026, 10)), []);
	});

	it("moves on with the calendar from the current month, not from a past one", () => {
		const january = at(2027, 1, 1, 0);
		const following = new MonthCursor();
		assert.equal(following.resolve(entries, january).month, month(2027, 1));
		following.select(month(2026, 11), NOW);
		assert.equal(following.resolve(entries, january).month, month(2026, 11));
		// Back to the current month: follows again.
		following.select(month(2026, 12), NOW);
		assert.equal(following.resolve(entries, january).month, month(2027, 1));
	});

	it("never goes out of bounds, even if the first month loses its sessions", () => {
		const cursor = new MonthCursor();
		cursor.select(month(2026, 9), NOW);
		assert.equal(cursor.resolve([entry(at(2026, 11, 3))], NOW).month, month(2026, 11));
	});

	it("stays on the current month with no sessions, or only later ones", () => {
		assert.equal(new MonthCursor().resolve([], NOW).first, month(2026, 12));
		const later = new MonthCursor().resolve([entry(at(2027, 2, 1))], NOW);
		assert.deepEqual([later.month, later.first], [month(2026, 12), month(2026, 12)]);
	});
});

describe("sessions of a month", () => {
	it("puts a session across two months in the one it started in", () => {
		const across = entry(at(2026, 11, 30, 23), at(2026, 12, 1, 2));
		assert.deepEqual(entriesInMonth([across], month(2026, 11)), [across]);
		assert.deepEqual(entriesInMonth([across], month(2026, 12)), []);
	});

	it("finds the latest earlier session, skipping empty months", () => {
		const entries = [entry(at(2026, 7, 1)), entry(at(2026, 8, 20)), entry(at(2026, 12, 5))];
		assert.equal(lastStartBefore(entries, month(2026, 12)), at(2026, 8, 20));
		assert.equal(lastStartBefore(entries, month(2026, 7)), null);
	});
});
