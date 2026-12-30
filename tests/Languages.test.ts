// tests/Languages.test.ts
// The plugin's language and the system's, really set apart: each case runs
// fixtures/languages.ts in a process of its own. Checks that the dates on
// screen follow the plugin's language and that the exported files do not
// change with either (what they contain was recorded before the dates
// started to follow the plugin's language).

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import process from "node:process";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

interface Output {
	systemLocale: string;
	files: Record<string, string>;
	shown: string[];
}

function run(obsidian: string, system: string): Output {
	const script = fileURLToPath(new URL("./fixtures/languages.mjs", import.meta.url));
	const stdout = execFileSync(process.execPath, [script], {
		encoding: "utf8",
		env: {
			...process.env,
			TZ: "Europe/Madrid",
			LC_ALL: `${system.replace("-", "_")}.UTF-8`,
			TEST_OBSIDIAN_LOCALE: obsidian,
		},
	});
	return JSON.parse(stdout) as Output;
}

// The generic CSV has always had its header in the plugin's language.
const HEADER_EN = "Date,Start time,End time,Duration,Task,Project,Client,Source note,tt-id";
const HEADER_ES = "Fecha,Hora inicio,Hora fin,Duración,Tarea,Proyecto,Cliente,Nota de origen,tt-id";

const expectedFiles = (genericHeader: string): Record<string, string> => ({
	"exports/task-tracker-export_2026-11-07_090503.csv": [
		genericHeader,
		'2026-11-06,00:04:05,00:34:06,00:30:01,"Call ""Acme"", part 1",Web,"Acme, Inc.","Notes/Work, 2026.md",a',
		'2026-11-06,15:04:05,16:10:00,01:05:55,Café; review,,,"Notes/Work, 2026.md",b',
		'2026-12-31,23:30:00,01:00:00,01:30:00,Late shift,,,"Notes/Work, 2026.md",c',
		"",
	].join("\r\n"),
	"exports/toggl-export_2026-11-07_090503.csv": [
		"Email,Description,Start date,Start time,Duration,Project,Client",
		'a@b.co,"Call ""Acme"", part 1",2026-11-06,00:04:05,00:30:01,Web,"Acme, Inc."',
		"a@b.co,Café; review,2026-11-06,15:04:05,01:05:55,,",
		"a@b.co,Late shift,2026-12-31,23:30:00,01:30:00,,",
		"",
	].join("\r\n"),
	"exports/clockify-export_2026-11-07_090503.csv": [
		"Email,Description,Start date,Start time,Duration,Project,Client",
		'a@b.co,"Call ""Acme"", part 1",2026-11-06,00:04,00:30,Web,"Acme, Inc."',
		"a@b.co,Café; review,2026-11-06,15:04,01:05,,",
		"a@b.co,Late shift,2026-12-31,23:30,01:30,,",
		"",
	].join("\r\n"),
});

const CASES: [obsidian: string, system: string, header: string, shown: string[]][] = [
	["en", "es-ES", HEADER_EN, ["Fri, 6 Nov 2026", "06/11/2026", "21:04:05"]],
	["es", "en-US", HEADER_ES, ["vie, 6 nov 2026", "6/11/2026", "9:04:05 p. m."]],
	["fr", "fr-FR", HEADER_EN, ["Fri, 6 Nov 2026", "06/11/2026", "21:04:05"]],
	["fr", "en-US", HEADER_EN, ["Fri, Nov 6, 2026", "11/6/2026", "9:04:05 PM"]],
	["en", "ja-JP", HEADER_EN, ["Fri, 6 Nov 2026", "06/11/2026", "21:04:05"]],
];

for (const [obsidian, system, header, shown] of CASES) {
	test(`Obsidian in ${obsidian} on a ${system} system: same exported files, dates in the plugin's language`, () => {
		const output = run(obsidian, system);
		assert.equal(output.systemLocale, system);
		assert.deepEqual(output.files, expectedFiles(header));
		assert.deepEqual(
			output.shown.map((text) => text.replace(/\s/g, " ")),
			shown,
		);
	});
}
