// ui/MonthNav.ts
// Month stepper and "no sessions this month" state, shared by the
// Dashboard and the Performance view (see core/MonthNavigation.ts).

import { setIcon } from "obsidian";
import { addMonths, startOfMonth } from "../core/dates";
import { MonthPosition } from "../core/MonthNavigation";
import { t } from "../i18n";

export type MonthArrow = "prev" | "next";

// "December 2026" / "diciembre de 2026", as used inside a sentence.
export function formatMonth(month: number): string {
	return new Date(month).toLocaleDateString(undefined, { month: "long", year: "numeric" });
}

// focusArrow: the view redraws itself on every step, which would drop the
// keyboard focus; it passes the arrow just used to get it back. At the end
// of the range that arrow is disabled, so the other one takes the focus.
export function renderMonthNav(
	container: Element,
	position: MonthPosition,
	onSelect: (month: number, arrow: MonthArrow) => void,
	focusArrow?: MonthArrow,
): void {
	const nav = container.createDiv({ cls: "task-time-tracker-month-nav" });
	const addArrow = (arrow: MonthArrow, icon: string, label: string, disabled: boolean): HTMLButtonElement => {
		const button = nav.createEl("button", { cls: "clickable-icon task-time-tracker-month-nav-btn" });
		setIcon(button, icon);
		button.setAttribute("aria-label", label);
		button.disabled = disabled;
		button.addEventListener("click", () => onSelect(addMonths(position.month, arrow === "prev" ? -1 : 1), arrow));
		return button;
	};

	const prev = addArrow("prev", "chevron-left", t("month.prev"), position.month <= position.first);
	const label = formatMonth(position.month);
	nav.createSpan({
		cls: "task-time-tracker-month-nav-label",
		text: label.charAt(0).toLocaleUpperCase() + label.slice(1),
	});
	const next = addArrow("next", "chevron-right", t("month.next"), position.month >= position.current);

	if (focusArrow) {
		const [wanted, other] = focusArrow === "prev" ? [prev, next] : [next, prev];
		(wanted.disabled ? other : wanted).focus();
	}
}

// lastStart: the latest earlier session. Its date and the button to its
// month only show when there is one.
export function renderMonthEmpty(
	container: Element,
	title: string,
	lastStart: number | null,
	onSelect: (month: number) => void,
): void {
	const wrap = container.createDiv({ cls: "task-time-tracker-dashboard-empty" });
	wrap.createEl("p", { cls: "task-time-tracker-dashboard-empty-title", text: title });
	if (lastStart === null) return;

	const date = new Date(lastStart).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
	wrap.createEl("p", { cls: "task-time-tracker-dashboard-empty-body", text: t("month.emptyPrevious", { date }) });
	const month = startOfMonth(lastStart);
	const button = wrap.createEl("button", { text: t("month.emptyGo", { month: formatMonth(month) }) });
	button.addEventListener("click", () => onSelect(month));
}
