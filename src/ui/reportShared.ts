// ui/reportShared.ts
// Pieces shared by the Dashboard and the Performance view besides the
// month stepper (see MonthNav.ts).

import { Notice } from "obsidian";
import { parseCheckboxLine, TaskIdentifier } from "../core/TaskIdentifier";
import { t } from "../i18n";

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
	const wrap = container.createDiv({ cls: "task-time-tracker-dashboard-empty" });
	wrap.createEl("p", { cls: "task-time-tracker-dashboard-empty-title", text: t("dashboard.emptyNeverTitle") });
	wrap.createEl("p", { cls: "task-time-tracker-dashboard-empty-body", text: body });
	const button = wrap.createEl("button", { text: t("dashboard.emptyNeverButton") });
	button.addEventListener("click", () => new Notice(t("dashboard.emptyNeverNotice")));
}
