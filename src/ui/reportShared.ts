// ui/reportShared.ts
// Frame shared by the Dashboard and the Performance view: root, header
// and never-tracked state (month stepper and empty month: MonthNav.ts).
// Its styles (.task-time-tracker-report-*) don't depend on the font size
// of each view, so both always look the same.

import { Notice } from "obsidian";
import { parseCheckboxLine, TaskIdentifier } from "../core/TaskIdentifier";
import { t } from "../i18n";
import { MonthPosition } from "../core/MonthNavigation";
import { MonthArrow, renderMonthNav } from "./MonthNav";

// Everything a report draws goes inside: sets the width and margins, and
// is the container whose width decides between the wide and narrow layout.
export function createReportRoot(content: Element): HTMLElement {
	content.empty();
	return content.createDiv({ cls: "task-time-tracker-report" });
}

export interface ReportHeaderOptions {
	title: string;
	// Large figure next to the title.
	total?: string;
	meta: string;
	// Left out when nothing was ever tracked: there are no months to visit.
	nav?: {
		position: MonthPosition;
		onSelect: (month: number, arrow: MonthArrow) => void;
		focusArrow?: MonthArrow;
	};
}

export function renderReportHeader(container: Element, { title, total, meta, nav }: ReportHeaderOptions): void {
	const header = container.createDiv({ cls: "task-time-tracker-report-header" });
	const heading = header.createDiv();
	const titleRow = heading.createDiv({ cls: "task-time-tracker-report-title-row" });
	titleRow.createDiv({ cls: "task-time-tracker-report-title" }).createEl("h1", { text: title });
	if (total !== undefined) titleRow.createSpan({ cls: "task-time-tracker-report-total", text: total });
	heading.createDiv({ cls: "task-time-tracker-report-meta", text: meta });
	if (nav) renderMonthNav(header, nav.position, nav.onSelect, nav.focusArrow);
}

// Current text of each task, by tt-id. A task whose source note was
// deleted is missing from the map: the caller falls back to the taskText
// saved on its sessions (always available, see types.ts), in italics,
// instead of a generic "not found".
export async function resolveTaskLabels(
	taskIdentifier: TaskIdentifier,
	taskIds: Iterable<string>,
): Promise<Map<string, string>> {
	const labels = new Map<string, string>();
	for (const taskId of new Set(taskIds)) {
		const resolved = await taskIdentifier.resolve(taskId);
		if (resolved) labels.set(taskId, parseCheckboxLine(resolved.lineText) ?? resolved.lineText);
	}
	return labels;
}

export function renderNeverTrackedEmpty(container: Element, body: string): void {
	const wrap = container.createDiv({ cls: "task-time-tracker-report-empty" });
	wrap.createEl("p", { cls: "task-time-tracker-report-empty-title", text: t("dashboard.emptyNeverTitle") });
	wrap.createEl("p", { cls: "task-time-tracker-report-empty-body", text: body });
	const button = wrap.createEl("button", { text: t("dashboard.emptyNeverButton") });
	button.addEventListener("click", () => new Notice(t("dashboard.emptyNeverNotice")));
}
