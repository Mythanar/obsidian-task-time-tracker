// tests/stubs/obsidian.ts
// Stands in for the "obsidian" package in tests, which ships types only.
// Just what the code reached by the tests needs at run time. The interface
// language comes from an environment variable because the plugin reads it
// once, when it loads.

import process from "node:process";

export const moment = { locale: (): string => process.env.TEST_OBSIDIAN_LOCALE ?? "en" };
export const Platform = { isMobile: false };
export class TFile {}
export class MarkdownView {}
