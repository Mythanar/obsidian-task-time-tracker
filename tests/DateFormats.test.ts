// tests/DateFormats.test.ts
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import process from "node:process";
import { test } from "node:test";
import type { Locale } from "../src/i18n";
import { createDateFormats, DateFormats } from "../src/i18n/dates";

process.env.TZ = "Europe/Madrid";

const at = (year: number, month: number, day: number, h = 0, m = 0, s = 0): number =>
	new Date(year, month - 1, day, h, m, s).getTime();
const DAY = at(2026, 11, 6, 9, 4, 5);

// Kinds of space (thin, non-breaking) vary between ICU versions.
const plain = (text: string): string => text.replace(/\s/g, " ");

function assertAll(language: Locale, system: string, expected: Partial<Record<keyof DateFormats, string>>): void {
	const formats = createDateFormats(language, system);
	const shown: Record<string, string> = {
		short: formats.short(DAY),
		shortWithYear: formats.shortWithYear(DAY),
		weekdayShort: formats.weekdayShort(DAY),
		weekdayShortWithYear: formats.weekdayShortWithYear(DAY),
		heading: formats.heading(DAY),
		weekday: formats.weekday(DAY),
		month: formats.month(DAY),
		numeric: formats.numeric(DAY),
		time: formats.time(DAY),
		timeShort: formats.timeShort(DAY),
		dateTime: formats.dateTime(DAY),
		range: formats.range(DAY, at(2026, 11, 12), false),
		joined: formats.joined(DAY, at(2026, 11, 12), "–"),
		signedPercent: formats.signedPercent(0.3),
	};
	for (const [key, value] of Object.entries(expected)) {
		assert.equal(plain(shown[key] as string), value, `${key}, ${language} on ${system}`);
	}
}

const SPANISH = {
	short: "6 nov",
	shortWithYear: "6 nov 2026",
	weekdayShort: "vie, 6 nov",
	weekdayShortWithYear: "vie, 6 nov 2026",
	heading: "viernes, 6 de noviembre",
	weekday: "vie",
	month: "noviembre de 2026",
	numeric: "6/11/2026",
	range: "6 – 12 nov",
	joined: "6 – 12 nov",
	signedPercent: "+30 %",
};
const DAY_FIRST = {
	short: "6 Nov",
	shortWithYear: "6 Nov 2026",
	weekdayShort: "Fri 6 Nov",
	weekdayShortWithYear: "Fri, 6 Nov 2026",
	heading: "Friday 6 November",
	weekday: "Fri",
	month: "November 2026",
	numeric: "06/11/2026",
	range: "6 – 12 Nov",
	joined: "6 – 12 Nov",
	signedPercent: "+30%",
};
const MONTH_FIRST = {
	short: "Nov 6",
	shortWithYear: "Nov 6, 2026",
	weekdayShort: "Fri, Nov 6",
	weekdayShortWithYear: "Fri, Nov 6, 2026",
	heading: "Friday, November 6",
	weekday: "Fri",
	month: "November 2026",
	numeric: "11/6/2026",
	range: "Nov 6 – 12",
	joined: "Nov 6 – 12",
	signedPercent: "+30%",
};
const CLOCK_24_ES = { time: "9:04:05", timeShort: "09:04", dateTime: "6/11/2026, 9:04:05" };
const CLOCK_24_EN = { time: "09:04:05", timeShort: "09:04", dateTime: "06/11/2026, 09:04:05" };

test("Spanish is the same on any system, day first", () => {
	for (const system of ["es-ES", "en-US", "fr-FR", "ja-JP"]) assertAll("es", system, SPANISH);
});

test("English puts the month first only if the system does, with the year last", () => {
	for (const system of ["en-US", "en-CA"]) assertAll("en", system, MONTH_FIRST);
	for (const system of ["es-ES", "en-GB", "fr-FR", "de-DE", "ja-JP", "zh-CN", "ko-KR", "hu-HU"]) {
		assertAll("en", system, DAY_FIRST);
	}
});

test("The 12- or 24-hour clock follows the system, AM/PM the plugin", () => {
	assertAll("es", "es-ES", CLOCK_24_ES);
	assertAll("es", "en-US", { time: "9:04:05 a. m.", timeShort: "9:04 a. m.", dateTime: "6/11/2026, 9:04:05 a. m." });
	assertAll("es", "es-MX", { time: "9:04:05 a. m.", timeShort: "9:04 a. m." });
	assertAll("en", "es-ES", CLOCK_24_EN);
	assertAll("en", "ja-JP", CLOCK_24_EN);
	assertAll("en", "en-US", { time: "9:04:05 AM", timeShort: "9:04 AM", dateTime: "11/6/2026, 9:04:05 AM" });
	// Day first and a 12-hour clock.
	assertAll("en", "es-MX", { numeric: "06/11/2026", time: "9:04:05 AM", timeShort: "9:04 AM" });
});

test("Midnight and noon", () => {
	const midnight = at(2026, 11, 6, 0, 4, 5);
	const noon = at(2026, 11, 6, 12, 0, 0);
	const shown = (language: Locale, system: string): string[] => {
		const formats = createDateFormats(language, system);
		return [formats.time(midnight), formats.timeShort(midnight), formats.timeShort(noon)].map(plain);
	};
	assert.deepEqual(shown("es", "es-ES"), ["0:04:05", "00:04", "12:00"]);
	assert.deepEqual(shown("en", "es-ES"), ["00:04:05", "00:04", "12:00"]);
	assert.deepEqual(shown("es", "en-US"), ["12:04:05 a. m.", "12:04 a. m.", "12:00 p. m."]);
	assert.deepEqual(shown("en", "en-US"), ["12:04:05 AM", "12:04 AM", "12:00 PM"]);
});

test("A time never breaks across lines", () => {
	for (const language of ["en", "es"] as const) {
		const formats = createDateFormats(language, "en-US");
		assert.doesNotMatch(formats.time(DAY) + formats.timeShort(DAY), /[^\S\u00a0]/);
	}
});

test("Ranges across months and years, and joined by a word", () => {
	const [oct, nov, dec, jan] = [at(2026, 10, 28), at(2026, 11, 3), at(2026, 12, 30), at(2027, 1, 2)];
	const shown = (language: Locale, system: string): string[] => {
		const formats = createDateFormats(language, system);
		return [
			formats.range(oct, nov, false),
			formats.range(dec, jan, true),
			formats.joined(oct, nov, "–"),
			formats.joined(at(2026, 11, 17), at(2026, 11, 23), language === "es" ? "y" : "and"),
			// Same month name, another year: both written out.
			formats.joined(at(2025, 11, 17), at(2026, 11, 23), "–"),
		].map(plain);
	};
	assert.deepEqual(shown("es", "en-US"), [
		"28 oct – 3 nov",
		"30 dic 2026 – 2 ene 2027",
		"28 oct – 3 nov",
		"17 y 23 nov",
		"17 nov – 23 nov",
	]);
	assert.deepEqual(shown("en", "es-ES"), [
		"28 Oct – 3 Nov",
		"30 Dec 2026 – 2 Jan 2027",
		"28 Oct – 3 Nov",
		"17 and 23 Nov",
		"17 Nov – 23 Nov",
	]);
	assert.deepEqual(shown("en", "en-US"), [
		"Oct 28 – Nov 3",
		"Dec 30, 2026 – Jan 2, 2027",
		"Oct 28 – Nov 3",
		"Nov 17 and 23",
		"Nov 17 – Nov 23",
	]);
});

test("Nothing else in the plugin formats dates or numbers for the user", () => {
	const files = readdirSync("src", { recursive: true, encoding: "utf8" }).filter(
		(file) => file.endsWith(".ts") && file.replace(/\\/g, "/") !== "i18n/dates.ts",
	);
	assert.ok(files.length > 20);
	const offenders = files.filter((file) =>
		/\.toLocale(Date|Time)?String\(|\bIntl\.(DateTime|Number|RelativeTime)Format/.test(readFileSync(`src/${file}`, "utf8")),
	);
	assert.deepEqual(offenders, [], "use `dates` from src/i18n instead");
});
