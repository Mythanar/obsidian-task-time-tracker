// ui/PerformanceView.ts
// Performance — read-only panel about how the time of one month was
// spread: averages, most interrupted task, longest session, and each
// day's start, end and gaps. Only finished days: today is left out
// completely (see core/PerformanceStats.ts). Lives in its own tab, like
// the Dashboard, and adapts to its width if moved to a sidebar.

import { ItemView, setIcon, WorkspaceLeaf } from "obsidian";
import { startOfDay } from "../core/dates";
import { entriesInMonth, lastStartBefore, MonthCursor } from "../core/MonthNavigation";
import { computeMonthStats, DayStats, finishedDayEntries, MonthStats, TimeSpan } from "../core/PerformanceStats";
import { TaskIdentifier } from "../core/TaskIdentifier";
import { formatDuration } from "../core/TrackingEngine";
import { t } from "../i18n";
import { TimeEntry } from "../types";
import { formatMonth, MonthArrow, renderMonthEmpty } from "./MonthNav";
import { createReportRoot, renderNeverTrackedEmpty, renderReportHeader, resolveTaskLabels } from "./reportShared";
import { getDaySpan } from "./sessionEdit";

export const PERFORMANCE_VIEW_TYPE = "task-time-tracker-performance-view";
export const PERFORMANCE_ICON = "activity";

const DAY_CHECK_MS = 30000;
const NO_VALUE = "—";

function formatDay(ms: number): string {
	return new Date(ms).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
}

// Hours and minutes in the system's format: "09:04" or "9:04 AM". The
// leading zero only suits the 24-hour clock.
function formatTime(ms: number): string {
	const hour12 = new Intl.DateTimeFormat(undefined, { hour: "numeric" }).resolvedOptions().hour12;
	const text = new Date(ms).toLocaleTimeString(undefined, { hour: hour12 ? "numeric" : "2-digit", minute: "2-digit" });
	// Never split "9:04" from "AM" when a range wraps on a phone.
	return text.replace(/\s/g, "\u00a0");
}

function formatRange(span: TimeSpan): string {
	return `${formatTime(span.start)} – ${formatTime(span.end)}`;
}

function plural(count: number, singular: string, pluralText: string): string {
	return `${count} ${count === 1 ? singular : pluralText}`;
}

export class PerformanceView extends ItemView {
	private monthCursor = new MonthCursor();
	private renderedToday: number | null = null;
	// Unfolded days, by dayStart: kept across refreshes and month changes.
	private openDays = new Set<number>();
	// Same guard as DashboardView.renderToken: task names are resolved
	// after drawing.
	private renderToken = 0;

	constructor(
		leaf: WorkspaceLeaf,
		private getEntries: () => TimeEntry[],
		private taskIdentifier: TaskIdentifier,
	) {
		super(leaf);
	}

	getViewType(): string {
		return PERFORMANCE_VIEW_TYPE;
	}

	getDisplayText(): string {
		return t("performance.title");
	}

	getIcon(): string {
		return PERFORMANCE_ICON;
	}

	async onOpen(): Promise<void> {
		// Yesterday comes in when the day changes, and with it maybe a new
		// month.
		this.registerInterval(
			window.setInterval(() => {
				if (startOfDay(Date.now()) !== this.renderedToday) void this.render();
			}, DAY_CHECK_MS),
		);
		await this.render();
	}

	async onClose(): Promise<void> {}

	refresh(): void {
		void this.render();
	}

	private goToMonth(month: number, focusArrow: MonthArrow): void {
		this.monthCursor.select(month, Date.now());
		void this.render(focusArrow);
	}

	private async render(focusArrow?: MonthArrow): Promise<void> {
		const token = ++this.renderToken;
		const content = this.containerEl.children[1];
		if (!content) return;
		const root = createReportRoot(content);

		const now = Date.now();
		this.renderedToday = startOfDay(now);
		const allEntries = this.getEntries();
		const finished = finishedDayEntries(allEntries, now);
		const position = this.monthCursor.resolve(finished, now);
		const { month } = position;
		const isCurrent = month === position.current;
		const stats = computeMonthStats(allEntries, month, now);

		const meta = [
			plural(stats.days.length, t("log.day.singular"), t("log.day.plural")),
			plural(stats.sessionCount, t("log.session.singular"), t("log.session.plural")),
		];
		if (isCurrent && stats.days.length > 0) meta.push(t("performance.untilYesterday"));
		renderReportHeader(root, {
			title: t("performance.title"),
			meta: meta.join(" · "),
			nav:
				allEntries.length > 0
					? { position, onSelect: (target, arrow) => this.goToMonth(target, arrow), focusArrow }
					: undefined,
		});

		if (allEntries.length === 0) {
			renderNeverTrackedEmpty(root, t("performance.emptyNeverBody"));
			return;
		}

		if (stats.days.length === 0) {
			const title = isCurrent ? t("performance.emptyCurrent") : t("month.emptyPast", { month: formatMonth(month) });
			renderMonthEmpty(root, title, lastStartBefore(finished, month), (target) => this.goToMonth(target, "prev"));
			return;
		}

		const container = root.createDiv({ cls: "task-time-tracker-performance" });
		this.renderAverages(container, stats);
		const taskNames = this.renderHighlights(container, stats, entriesInMonth(finished, month));
		this.renderDays(container, stats.days);

		// Drawn first with the name saved on the session, then updated: the
		// task may have been renamed, or its note deleted (italics).
		const labels = await resolveTaskLabels(this.taskIdentifier, taskNames.keys());
		if (token !== this.renderToken) return;
		for (const [taskId, elements] of taskNames) {
			const label = labels.get(taskId);
			for (const el of elements) {
				if (label === undefined) el.addClass("is-italic");
				else el.setText(label);
			}
		}
	}

	private renderAverages(container: Element, stats: MonthStats): void {
		const grid = container.createDiv({ cls: "task-time-tracker-performance-averages" });
		const add = (label: string, value: number | null, note: string): void => {
			const block = grid.createDiv();
			block.createDiv({ cls: "task-time-tracker-performance-label", text: label });
			block.createDiv({
				cls: "task-time-tracker-performance-average",
				text: value === null ? NO_VALUE : formatDuration(value),
			});
			block.createDiv({ cls: "task-time-tracker-performance-note", text: note });
		};
		add(t("performance.dailyAverage"), stats.dailyAverageMs, t("performance.dailyAverageNote"));
		add(
			t("performance.weeklyAverage"),
			stats.weeklyAverageMs,
			stats.weekCount === 0
				? t("performance.noFullWeeks")
				: plural(stats.weekCount, t("performance.fullWeek.singular"), t("performance.fullWeek.plural")),
		);
	}

	// Returns the elements showing a task name, by tt-id, so render() can
	// update them once resolved.
	private renderHighlights(container: Element, stats: MonthStats, monthEntries: TimeEntry[]): Map<string, HTMLElement[]> {
		const taskNames = new Map<string, HTMLElement[]>();
		const grid = container.createDiv({ cls: "task-time-tracker-performance-cards" });
		const add = (label: string, name: string, note: string, taskId?: string): void => {
			const card = grid.createDiv({ cls: "task-time-tracker-performance-card" });
			card.createDiv({ cls: "task-time-tracker-performance-label", text: label });
			const nameEl = card.createDiv({ cls: "task-time-tracker-performance-card-name", text: name });
			card.createDiv({ cls: "task-time-tracker-performance-note", text: note });
			if (taskId !== undefined) taskNames.set(taskId, [...(taskNames.get(taskId) ?? []), nameEl]);
		};

		const { mostInterrupted, longest } = stats;
		if (mostInterrupted) {
			const { taskId, count } = mostInterrupted;
			add(
				t("performance.mostInterrupted"),
				monthEntries.find((entry) => entry.taskId === taskId)?.taskText ?? "",
				plural(count, t("performance.shortSession.singular"), t("performance.shortSession.plural")),
				taskId,
			);
		} else {
			add(t("performance.mostInterrupted"), t("performance.none"), t("performance.noShortSessions"));
		}
		if (longest) {
			add(
				t("performance.longestSession"),
				longest.taskText,
				`${formatDuration(longest.end - longest.start)} · ${formatDay(longest.start)}`,
				longest.taskId,
			);
		}
		return taskNames;
	}

	private renderDays(container: Element, days: DayStats[]): void {
		const block = container.createDiv();
		block.createEl("h3", { cls: "task-time-tracker-performance-days-title", text: t("dashboard.byDayHeading") });
		// Column titles, wide layout only. Hidden from screen readers: each
		// row is read as one button and names its own untracked time.
		const head = block.createDiv({
			cls: "task-time-tracker-performance-columns task-time-tracker-performance-days-head",
			attr: { "aria-hidden": "true" },
		});
		head.createSpan({ cls: "is-day", text: t("performance.columnDay") });
		head.createSpan({ cls: "is-range", text: t("performance.columnRange") });
		head.createSpan({ cls: "is-total", text: t("performance.columnTotal") });
		head.createSpan({ cls: "is-untracked", text: t("performance.columnUntracked") });
		for (const day of days) this.renderDay(block, day);
	}

	private renderDay(container: Element, day: DayStats): void {
		const item = container.createDiv({ cls: "task-time-tracker-performance-day" });
		const row = item.createEl("button", {
			cls: "task-time-tracker-performance-columns task-time-tracker-performance-day-row",
		});
		setIcon(row.createSpan({ cls: "is-chevron" }), "chevron-right");
		row.createSpan({ cls: "is-day", text: formatDay(day.dayStart) });

		const range = row.createSpan({ cls: "is-range", text: formatRange(day) });
		const daySpan = getDaySpan(day.start, day.end);
		// Non-breaking space: on a phone the range can wrap (AM/PM), and the
		// "+1" must stay with the end time.
		if (daySpan > 0) range.createSpan({ cls: "task-time-tracker-performance-nextday", text: `\u00a0+${daySpan}` });

		const mark = row.createSpan({ cls: "is-mark" });
		if (day.overAveragePct !== null) {
			mark.setText(
				(day.overAveragePct / 100).toLocaleString(undefined, { style: "percent", signDisplay: "always" }),
			);
			mark.createSpan({ cls: "is-wide-only", text: ` ${t("performance.overAverage")}` });
		}
		row.createSpan({ cls: "is-total", text: formatDuration(day.totalMs) });
		const untracked = row.createSpan({ cls: "is-untracked", text: formatDuration(day.untrackedMs) });
		untracked.createSpan({ cls: "is-narrow-only", text: ` ${t("performance.untracked")}` });

		// Folds in place, without a render(): keeps the scroll position and
		// the keyboard focus on the row.
		let detail: HTMLElement | null = null;
		const update = (): void => {
			const open = this.openDays.has(day.dayStart);
			row.setAttribute("aria-expanded", String(open));
			detail?.remove();
			detail = open ? this.renderDayDetail(item, day) : null;
		};
		row.addEventListener("click", () => {
			if (!this.openDays.delete(day.dayStart)) this.openDays.add(day.dayStart);
			update();
		});
		update();
	}

	private renderDayDetail(container: Element, day: DayStats): HTMLElement {
		const detail = container.createDiv({ cls: "task-time-tracker-performance-day-detail" });
		const bar = detail.createDiv({
			cls: "task-time-tracker-performance-bar",
			attr: { role: "img", "aria-label": t("performance.barLabel") },
		});
		const length = Math.max(1, day.end - day.start);
		for (const segment of day.segments) {
			bar.createDiv({ cls: "task-time-tracker-performance-bar-segment" }).setCssProps({
				"--tt-segment-start": `${((segment.start - day.start) / length) * 100}%`,
				"--tt-segment-width": `${((segment.end - segment.start) / length) * 100}%`,
			});
		}

		if (day.gaps.length === 0) return detail;
		detail.createDiv({
			cls: "task-time-tracker-performance-note",
			text: plural(day.gaps.length, t("performance.gap.singular"), t("performance.gap.plural")),
		});
		const list = detail.createDiv({ cls: "task-time-tracker-performance-gaps" });
		for (const gap of day.gaps) {
			const gapRow = list.createDiv({ cls: "task-time-tracker-performance-gap" });
			gapRow.createSpan({ text: formatRange(gap) });
			gapRow.createSpan({ text: formatDuration(gap.end - gap.start) });
		}
		return detail;
	}
}
