// core/dates.ts
// Local-calendar helpers shared by every view that groups sessions by
// day, week or month. All of them go through the Date constructor (never
// "+ n * 86400000"), so they stay right across daylight saving changes.

export function startOfDay(ms: number): number {
	const d = new Date(ms);
	return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0).getTime();
}

export function addDays(dateAtMidnightMs: number, days: number): number {
	const d = new Date(dateAtMidnightMs);
	return new Date(d.getFullYear(), d.getMonth(), d.getDate() + days, 0, 0, 0, 0).getTime();
}

// Monday-to-Sunday week (ISO convention), from any date within it.
export function startOfWeek(ms: number): number {
	const dayStart = startOfDay(ms);
	const weekday = new Date(dayStart).getDay(); // 0 = Sunday ... 6 = Saturday
	const diffToMonday = weekday === 0 ? -6 : 1 - weekday;
	return addDays(dayStart, diffToMonday);
}

export function startOfMonth(ms: number): number {
	const d = new Date(ms);
	return new Date(d.getFullYear(), d.getMonth(), 1, 0, 0, 0, 0).getTime();
}

export function addMonths(ms: number, months: number): number {
	const d = new Date(ms);
	return new Date(d.getFullYear(), d.getMonth() + months, 1, 0, 0, 0, 0).getTime();
}
