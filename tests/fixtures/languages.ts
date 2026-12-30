// tests/fixtures/languages.ts
// Run by Languages.test.ts in a process of its own, once per combination
// of Obsidian and system language: both are fixed when a process starts.
// Prints the exported files and a few dates as JSON.

import process from "node:process";
import { mock } from "node:test";
import { ExportManager } from "../../src/export/ExportManager";
import { dates } from "../../src/i18n";
import { TimeEntry } from "../../src/types";

// The export time is part of the file names.
mock.timers.enable({ apis: ["Date"], now: new Date(2026, 10, 7, 9, 5, 3) });

const at = (month: number, day: number, h: number, m: number, s: number): number =>
	new Date(2026, month - 1, day, h, m, s).getTime();
const entry = (id: string, taskText: string, start: number, end: number): TimeEntry => ({
	id,
	taskId: id,
	taskText,
	filePath: "Notes/Work, 2026.md",
	start,
	end,
});
const entries = [
	entry("b", "Café; review", at(11, 6, 15, 4, 5), at(11, 6, 16, 10, 0)),
	entry("a", 'Call "Acme", part 1', at(11, 6, 0, 4, 5), at(11, 6, 0, 34, 6)),
	entry("c", "Late shift", at(12, 31, 23, 30, 0), at(12, 31, 23, 30, 0) + 5400000),
];

const files: Record<string, string> = {};
const app = {
	vault: {
		getFolderByPath: () => ({}),
		create: (path: string, text: string) => {
			files[path] = text;
			return Promise.resolve();
		},
	},
};
const projects = {
	getProjectForTask: (id: string) => (id === "a" ? { id: "p", name: "Web" } : null),
	getClientForTask: (id: string) => (id === "a" ? { id: "k", name: "Acme, Inc." } : null),
};
const manager = new ExportManager(app as never, { resolve: () => Promise.resolve(null) } as never, projects as never);

const from = at(11, 1, 0, 0, 0);
const to = at(12, 31, 23, 59, 59);
await manager.exportToCsv(entries, from, to, "exports");
await manager.exportToTogglCsv(entries, from, to, { email: "a@b.co", includeProjectClient: true }, "exports");
await manager.exportToClockifyCsv(entries, from, to, { email: "a@b.co", includeProject: true, includeClient: true }, "exports");

const evening = at(11, 6, 21, 4, 5);
process.stdout.write(
	JSON.stringify({
		systemLocale: new Intl.DateTimeFormat().resolvedOptions().locale,
		files,
		shown: [dates.weekdayShortWithYear(evening), dates.numeric(evening), dates.time(evening)],
	}),
);
