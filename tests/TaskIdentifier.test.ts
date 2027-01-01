// tests/TaskIdentifier.test.ts
// Where appendTaskId() puts the tt-id (see src/core/TaskIdentifier.ts).
// Tasks reads its fields from the end of the line, so the tt-id must sit
// before them; an Obsidian block id (^id) must stay last; and a line that
// is already right must come out identical.

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { appendTaskId } from "../src/core/TaskIdentifier";

const ID = "AbCd1234";
const T = `[tt-id:: ${ID}]`;

// [label, text before the tt-id, what must stay after it]
type Case = [string, string, string];

const cases: Record<string, Case[]> = {
	"block id": [
		["alone", "- [ ] a", "^web1"],
		["after an emoji date", "- [ ] a", "📅 2027-01-15 ^web1"],
		["after a priority", "- [ ] a", "⏫ ^web-1"],
	],
	"Dataview format": [
		["due", "- [ ] a", "[due:: 2027-01-15]"],
		["priority", "- [ ] a", "[priority:: high]"],
		["repeat", "- [ ] a", "[repeat:: every week]"],
		["parentheses", "- [ ] a", "(due:: 2027-01-15)"],
		["comma separated", "- [ ] a", "[start:: 2027-01-10], [due:: 2027-01-15]"],
		["two spaces, as Tasks writes them", "- [ ] a", " [created:: 2027-01-01]  [scheduled:: 2027-01-10]"],
		["completion", "- [x] a", "[completion:: 2027-01-15]"],
		["cancelled", "- [-] a", "[cancelled:: 2027-01-15]"],
		["onCompletion", "- [ ] a", "[onCompletion:: delete]"],
		["id and dependsOn", "- [ ] a", "[id:: abc123] [dependsOn:: d_1, e-2]"],
		["with block id", "- [ ] a", "[due:: 2027-01-15] ^web1"],
	],
	"trailing tags": [
		["after a date", "- [ ] a", "📅 2027-01-15 #work"],
		["several, between and after fields", "- [ ] a", "⏫ #one 📅 2027-01-15 #two #three/sub"],
		["after a Dataview field", "- [ ] a", "[due:: 2027-01-15] #work"],
		["before a block id", "- [ ] a", "📅 2027-01-15 #work ^web1"],
	],
	"emoji variants": [
		["📆", "- [ ] a", "📆 2027-01-15"],
		["🗓", "- [ ] a", "🗓 2027-01-15"],
		["🗓 with variation selector", "- [ ] a", "🗓\uFE0F 2027-01-15"],
		["⌛", "- [ ] a", "⌛ 2027-01-15"],
		["priority with variation selector", "- [ ] a", "⏫\uFE0F"],
		["two spaces before the date", "- [ ] a", "📅  2027-01-15"],
		["dependsOn list", "- [ ] a", "⛔ abc123, def456"],
	],
};

for (const [group, list] of Object.entries(cases)) {
	describe(group, () => {
		for (const [label, text, rest] of list) {
			const right = `${text} ${T} ${rest}`;
			it(`${label}: inserts the tt-id before it`, () => {
				assert.equal(appendTaskId(`${text} ${rest}`, ID), right);
			});
			it(`${label}: leaves a correct line identical`, () => {
				assert.equal(appendTaskId(right, ID), right);
			});
			it(`${label}: repairs a tt-id left at the end`, () => {
				assert.equal(appendTaskId(`${text} ${rest} ${T}`, ID), right);
			});
		}
	});
}

describe("emoji glued to the text", () => {
	it("repairs a tt-id left at the end", () => {
		assert.equal(appendTaskId(`- [ ] a📅 2027-01-15 ${T}`, ID), `- [ ] a ${T}📅 2027-01-15`);
	});
});

describe("correct lines are not touched", () => {
	const lines = [
		`- [ ] a ${T}`,
		`- [ ] a #work ${T}`,
		`- [ ] a ${T} #work`,
		`- [ ] a ${T} text typed afterwards`,
		`- [ ] a ${T}  📅 2027-01-15`,
		`- [ ] a ${T} 📅 2027-01-15  `,
		`- [ ] a ${T} 📅 2027-01-15\r`,
		`> - [ ] a ${T} 📅 2027-01-15`,
	];
	for (const line of lines) {
		it(JSON.stringify(line), () => {
			assert.equal(appendTaskId(line, ID), line);
		});
	}
});

describe("insertion keeps the rest of the line", () => {
	it("goes after trailing tags when there is no Tasks field", () => {
		assert.equal(appendTaskId("- [ ] a #work", ID), `- [ ] a #work ${T}`);
	});
	it("does not treat a mid-text ^ as a block id", () => {
		assert.equal(appendTaskId("- [ ] 2^8", ID), `- [ ] 2^8 ${T}`);
	});
});
