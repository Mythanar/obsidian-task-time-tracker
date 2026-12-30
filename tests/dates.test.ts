// tests/dates.test.ts
// Shared local-calendar helpers (see src/core/dates.ts), in a time zone
// with daylight saving changes.

import assert from "node:assert/strict";
import process from "node:process";
import { describe, it } from "node:test";
import { addDays, addMonths, startOfDay, startOfMonth, startOfWeek } from "../src/core/dates";

process.env.TZ = "Europe/Madrid";

const at = (y: number, m: number, d: number, h = 0, min = 0): number => new Date(y, m - 1, d, h, min).getTime();

describe("dates", () => {
	it("starts the week on Monday, Sunday included in the week before", () => {
		assert.equal(startOfWeek(at(2026, 12, 7, 10)), at(2026, 12, 7));
		assert.equal(startOfWeek(at(2026, 12, 13, 23, 59)), at(2026, 12, 7));
		assert.equal(startOfWeek(at(2027, 1, 1)), at(2026, 12, 28));
	});

	it("moves by calendar day across daylight saving changes", () => {
		// 25-hour day (Oct 25, 2026) and 23-hour day (Mar 29, 2026).
		assert.equal(addDays(at(2026, 10, 25), 1), at(2026, 10, 26));
		assert.equal(at(2026, 10, 26) - at(2026, 10, 25), 25 * 3600000);
		assert.equal(addDays(at(2026, 3, 29), 1), at(2026, 3, 30));
		assert.equal(startOfDay(at(2026, 10, 25, 23)), at(2026, 10, 25));
	});

	it("moves by month across years and different month lengths", () => {
		assert.equal(startOfMonth(at(2026, 12, 31, 23, 59)), at(2026, 12, 1));
		assert.equal(addMonths(at(2026, 12, 31), 1), at(2027, 1, 1));
		assert.equal(addMonths(at(2026, 3, 31), -1), at(2026, 2, 1));
	});
});
