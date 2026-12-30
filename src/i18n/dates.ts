// i18n/dates.ts
// Every date, time and percentage shown to the user. The words follow the
// plugin's language, not the system's: otherwise a Spanish system with
// Obsidian in English reads "Last session: vie, 6 nov". Two things still
// come from the system:
// - the 12- or 24-hour clock (only its "AM"/"a. m." is translated);
// - in English, whether the month goes before the day.
// Has no import from "obsidian", so tests can try any pair of languages.
// The plugin uses the instance created in index.ts.

import type { Locale } from "./index";

export interface DateFormats {
	// "6 Nov"
	short(ms: number): string;
	// "6 Nov 2026"
	shortWithYear(ms: number): string;
	// "Fri 6 Nov"
	weekdayShort(ms: number): string;
	// "Fri, 6 Nov 2026"
	weekdayShortWithYear(ms: number): string;
	// "Friday 6 November"
	heading(ms: number): string;
	// "Fri"
	weekday(ms: number): string;
	// "November 2026"
	month(ms: number): string;
	// "06/11/2026"
	numeric(ms: number): string;
	// "9:04:05 AM"
	time(ms: number): string;
	// "9:04 AM"
	timeShort(ms: number): string;
	// "06/11/2026, 9:04:05 AM"
	dateTime(ms: number): string;
	// "6 – 12 Nov", with the month written once if it is the same
	range(start: number, end: number, withYear: boolean): string;
	// Same, around a given joiner: "6 and 12 Nov"
	joined(start: number, end: number, joiner: string): string;
	// 0.3 -> "+30%"
	signedPercent(ratio: number): string;
}

// American order only for a system that writes the month before the day
// AND the year last. Year-first systems (Japanese, for instance) have no
// match in English, so they get the default: day first.
function systemUsesMonthDayYear(systemLocale: string | undefined): boolean {
	const order = new Intl.DateTimeFormat(systemLocale, { year: "numeric", month: "short", day: "numeric" })
		.formatToParts(0)
		.map((part) => part.type);
	const month = order.indexOf("month");
	const day = order.indexOf("day");
	return month < day && day < order.indexOf("year");
}

// systemLocale: only passed by tests; undefined is the system's own.
export function createDateFormats(language: Locale, systemLocale?: string): DateFormats {
	const monthFirst = language === "en" && systemUsesMonthDayYear(systemLocale);
	const locale = language === "es" ? "es" : monthFirst ? "en-US" : "en-GB";
	const hour12 =
		new Intl.DateTimeFormat(systemLocale, { hour: "numeric" }).resolvedOptions().hour12 === true;
	// en-GB writes "am" in lowercase.
	const timeLocale = language === "en" && hour12 ? "en-US" : locale;

	// No formatter is kept: it would hold on to the time zone it was
	// created in, and the system's can change with Obsidian open.
	const date = (ms: number, options: Intl.DateTimeFormatOptions): string =>
		new Date(ms).toLocaleDateString(locale, options);
	const clock = (ms: number, hour: "numeric" | "2-digit", options: Intl.DateTimeFormatOptions): string =>
		new Date(ms)
			// hourCycle, not hour12: false, which can write midnight as 24:00.
			.toLocaleTimeString(timeLocale, { hour, minute: "2-digit", hourCycle: hour12 ? "h12" : "h23", ...options })
			// Never split "9:04" from "AM", or "a." from "m.", across lines.
			.replace(/\s/g, "\u00a0");

	const short = (ms: number): string => date(ms, { day: "numeric", month: "short" });
	const numeric = (ms: number): string => date(ms, {});
	const time = (ms: number): string =>
		clock(ms, language === "en" && !hour12 ? "2-digit" : "numeric", { second: "2-digit" });

	return {
		short,
		shortWithYear: (ms) => date(ms, { day: "numeric", month: "short", year: "numeric" }),
		weekdayShort: (ms) => date(ms, { weekday: "short", day: "numeric", month: "short" }),
		weekdayShortWithYear: (ms) =>
			date(ms, { weekday: "short", day: "numeric", month: "short", year: "numeric" }),
		heading: (ms) => date(ms, { weekday: "long", day: "numeric", month: "long" }),
		weekday: (ms) => date(ms, { weekday: "short" }),
		month: (ms) => date(ms, { month: "long", year: "numeric" }),
		numeric,
		time,
		// The leading zero only suits the 24-hour clock.
		timeShort: (ms) => clock(ms, hour12 ? "numeric" : "2-digit", {}),
		dateTime: (ms) => `${numeric(ms)}, ${time(ms)}`,
		range: (start, end, withYear) =>
			new Intl.DateTimeFormat(locale, {
				day: "numeric",
				month: "short",
				...(withYear ? { year: "numeric" } : {}),
			})
				.formatRange(start, end)
				// "6–12 nov" or "Nov 6 – 12" depending on the language: always
				// spaced, like every other range in the plugin.
				.replace(/\s*–\s*/, " – "),
		joined: (start, end, joiner) => {
			const a = new Date(start);
			const b = new Date(end);
			const sameMonth = a.getMonth() === b.getMonth() && a.getFullYear() === b.getFullYear();
			const from = sameMonth && !monthFirst ? String(a.getDate()) : short(start);
			const to = sameMonth && monthFirst ? String(b.getDate()) : short(end);
			return `${from} ${joiner} ${to}`;
		},
		signedPercent: (ratio) => ratio.toLocaleString(locale, { style: "percent", signDisplay: "always" }),
	};
}
