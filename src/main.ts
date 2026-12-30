import {
	Editor,
	MarkdownFileInfo,
	MarkdownView,
	Menu,
	Notice,
	Plugin,
	TAbstractFile,
	TFile,
	TFolder,
	WorkspaceLeaf,
} from "obsidian";
import { TrackingEngine } from "./core/TrackingEngine";
import { ProjectManager } from "./core/ProjectManager";
import { DATA_FORMAT_VERSION, StateStore } from "./core/StateStore";
import { isInTrackingFolders, isPathInFolder, renameInFolderList } from "./core/TrackingFolders";
import {
	computeMoveChanges,
	NoteMove,
	projectFoldersOutsideTracking,
	renameProjectFolders,
} from "./core/ProjectFolders";
import { TaskLocations, taskIdsIn } from "./core/TaskLocations";
import { MigrationReport, visibleSpaces } from "./core/ClientMigration";
import {
	extractCheckboxState,
	extractTaskId,
	ensureTaskId,
	isClosedCheckboxState,
	parseCheckboxLine,
	TaskIdentifier,
} from "./core/TaskIdentifier";
import { StatusBarWidget } from "./ui/StatusBarWidget";
import { TimeLogView, TIME_LOG_VIEW_TYPE } from "./ui/TimeLogView";
import { DashboardView, DASHBOARD_VIEW_TYPE } from "./ui/DashboardView";
import { PERFORMANCE_ICON, PERFORMANCE_VIEW_TYPE, PerformanceView } from "./ui/PerformanceView";
import { RecoveryModal } from "./ui/RecoveryModal";
import { ExportModal, ExportFormat } from "./ui/ExportModal";
import { ExportManager } from "./export/ExportManager";
import { SettingsTab } from "./settings/SettingsTab";
import { DeleteTaskResult, EntryUpdateResult, PluginSettings, PluginState, Project, TimeEntry } from "./types";
import { InlineTrackingBus } from "./ui/InlineTrackingBus";
import { createInlineTaskControlExtension } from "./ui/InlineTaskControlExtension";
import { t } from "./i18n";

/**
 * Task Time Tracker
 *
 * A closed task ([x] or [-]) can't be tracked; if it closes while
 * active, tracking stops on its own. Play/stop badge next to the
 * checkbox (Edit mode only) to start and stop tracking without using
 * the command.
 * Local-first: start/stop and persistence don't depend on network;
 * export is always a manual push, never real-time sync; no export
 * adapter calls an external API.
 */

// When the checkbox is checked in Edit mode, Obsidian saves the change
// to disk (and fires vault.on("modify")) with the editor's own ~2s
// debounce. To not depend on that delay, workspace.on("editor-change")
// is also listened to, reading the editor's live content; this own
// (much shorter) debounce avoids reacting to a transient line state
// while the user is still editing.
const EDITOR_CHANGE_DEBOUNCE_MS = 300;

// "Project by folder": note moves reported by Obsidian within this
// window are summed into one notice (a folder move reports every note in
// it, see handleRename()).
const MOVE_NOTICE_DELAY_MS = 500;

// Notes indexed per batch while building the task location index, then
// the build yields so a large vault doesn't freeze the interface.
const INDEX_BATCH_SIZE = 200;

// See applyTaskIdFormatClass().
const TASKID_FORMAT_BODY_CLASSES = ["task-time-tracker-taskid-reduced", "task-time-tracker-taskid-hidden"];

// Per-device flags (local storage, never data.json):
// - the highest data format this device has seen on disk or saved. Format
//   1 data showing up after that means an older plugin version (0.0.33 or
//   earlier) on another device overwrote the data (see checkDataFormat()).
// - whether this device already showed the format-2 migration notice.
const FORMAT_SEEN_KEY = "task-time-tracker-format-seen";
const MIGRATION_NOTICE_KEY = "task-time-tracker-migration-notice";
const MIGRATION_NOTICE_ID = "format-2";

// Copy of the data as it was before the format-2 migration, in the
// plugin's own folder (never in the user's notes). Written once, before
// the first save that persists the migration (see StateStore.ts#apply).
const MIGRATION_BACKUP_FILE = "data-backup-before-format-2.json";

// A notice text whose paragraphs are separated by a blank line ("\n\n" in
// the translation), one block per paragraph: a plain string would run
// them together. Text between "**" markers is shown in bold (built as DOM
// elements, never parsed as HTML).
function noticeFragment(text: string): DocumentFragment {
	return createFragment((fragment) => {
		for (const paragraph of text.split("\n\n")) {
			const block = fragment.createDiv({ cls: "task-time-tracker-notice-paragraph" });
			paragraph.split("**").forEach((part, index) => {
				if (part === "") return;
				if (index % 2 === 1) block.createEl("strong", { text: part });
				else block.appendText(part);
			});
		}
	});
}

// Export range from the modal's "YYYY-MM-DD" values: whole days, local time.
function rangeToMs(fromValue: string, toValue: string): { fromMs: number; toMs: number } {
	return {
		fromMs: new Date(`${fromValue}T00:00:00`).getTime(),
		toMs: new Date(`${toValue}T23:59:59.999`).getTime(),
	};
}

export default class TaskTimeTrackerPlugin extends Plugin {
	trackingEngine!: TrackingEngine;
	projectManager!: ProjectManager;
	statusBarWidget!: StatusBarWidget;
	taskIdentifier!: TaskIdentifier;
	exportManager!: ExportManager;
	store!: StateStore;
	// The "data from a newer version" notice is shown once per session,
	// not on every Sync delivery.
	private newerFormatNoticeShown = false;
	private overwrittenNoticeShown = false;
	private editorChangeDebounceTimer: number | null = null;
	private inlineControlsBus = new InlineTrackingBus();
	// tt-id -> current note (see core/TaskLocations.ts), for the
	// effective project of each task ("Project by folder").
	private taskLocations = new TaskLocations();
	// Latest session's note per task, cached per state object (the store
	// replaces the state wholesale on every write, see StateStore.ts).
	private latestPathsCache: { state: PluginState; paths: Map<string, string> } | null = null;
	// Note moves waiting for their notice (see handleRename()), with the
	// project list as it was before the first one.
	private pendingMoves: NoteMove[] = [];
	private projectsBeforeMoves: readonly Project[] | null = null;
	private moveNoticeTimer: number | null = null;

	// The in-memory state lives in StateStore and is replaced wholesale
	// after every write (read-before-write, see core/StateStore.ts), so it
	// is exposed as a getter: no consumer can hold on to a captured
	// reference to the state object.
	get pluginState(): PluginState {
		return this.store.getState();
	}

	async onload() {
		this.store = new StateStore({
			load: () => this.loadData(),
			save: async (state) => {
				await this.saveData(state);
				this.markFormatSeen(state.formatVersion);
			},
			backup: (raw) => this.writeMigrationBackup(raw),
		});
		await this.store.init();
		this.applyTaskIdFormatClass();
		this.checkNewerDataFormat();
		this.checkDataFormat();

		this.trackingEngine = new TrackingEngine(this.store);
		this.projectManager = new ProjectManager(this.store, (taskId) => this.locateTask(taskId));
		this.taskIdentifier = new TaskIdentifier(this.app);
		this.exportManager = new ExportManager(this.app, this.taskIdentifier, this.projectManager);
		this.statusBarWidget = new StatusBarWidget(
			this,
			() => this.trackingEngine.getActiveEntry(),
			() => void this.handleStatusBarClick(),
		);
		this.addSettingTab(new SettingsTab(this.app, this));

		this.registerView(
			TIME_LOG_VIEW_TYPE,
			(leaf) =>
				new TimeLogView(leaf, () => this.trackingEngine.getEntries(), this.taskIdentifier, {
					updateEntryTimes: (entryId, start, end) => this.updateEntryTimes(entryId, start, end),
					deleteEntry: (entryId) => this.deleteEntry(entryId),
					deleteTask: (taskId) => this.deleteTask(taskId),
					stopTracking: () => this.handleInlineStop(),
					resumeTracking: (taskId) => this.resumeTracking(taskId),
					getEntriesForTask: (taskId) => this.trackingEngine.getEntries().filter((e) => e.taskId === taskId),
					getProjects: () => this.projectManager.getProjects(),
					getItems: (kind) => this.projectManager.getItems(kind),
					getProjectForTask: (taskId) => this.projectManager.getProjectForTask(taskId),
					getProjectInfo: (taskId) => this.projectManager.getProjectInfo(taskId),
					getClientForTask: (taskId) => this.projectManager.getClientForTask(taskId),
					assign: (kind, taskId, id) => this.projectManager.assign(kind, taskId, id),
					bus: this.inlineControlsBus,
				}),
		);

		this.registerView(
			DASHBOARD_VIEW_TYPE,
			(leaf) =>
				new DashboardView(leaf, () => this.trackingEngine.getEntries(), this.taskIdentifier, {
					getProjectForTask: (taskId) => this.projectManager.getProjectForTask(taskId),
					getClientForTask: (taskId) => this.projectManager.getClientForTask(taskId),
				}),
		);

		this.registerView(
			PERFORMANCE_VIEW_TYPE,
			(leaf) => new PerformanceView(leaf, () => this.trackingEngine.getEntries(), this.taskIdentifier),
		);

		this.addRibbonIcon("bar-chart-3", t("ribbon.tooltip"), (evt: MouseEvent) => {
			const menu = new Menu();
			menu.addItem((item) =>
				item
					.setTitle(t("ribbon.dashboardItem"))
					.setIcon("bar-chart-3")
					.onClick(() => void this.activateMainTabView(DASHBOARD_VIEW_TYPE)),
			);
			menu.addItem((item) =>
				item
					.setTitle(t("performance.title"))
					.setIcon(PERFORMANCE_ICON)
					.onClick(() => void this.activateMainTabView(PERFORMANCE_VIEW_TYPE)),
			);
			menu.showAtMouseEvent(evt);
		});

		// Fallback: covers edits that don't go through an editor open in
		// Obsidian (external edits to the vault, sync between devices, or
		// the editor's own save to disk after its internal debounce).
		this.registerEvent(
			this.app.vault.on("modify", (file) => {
				void this.handleFileModified(file);
			}),
		);

		// A renamed or moved folder updates the stored Tracking folders and
		// project folders; any rename keeps the task location index up to
		// date (see handleRename). A deleted folder stays in both lists
		// ("Folder not found") and works again if it is recreated.
		this.registerEvent(
			this.app.vault.on("rename", (file, oldPath) => {
				void this.handleRename(file, oldPath);
			}),
		);
		this.registerEvent(
			this.app.vault.on("delete", (file) => {
				if (this.taskLocations.removeUnder(file.path)) this.onTaskLocationsChanged();
			}),
		);
		this.register(() => {
			if (this.moveNoticeTimer !== null) window.clearTimeout(this.moveNoticeTimer);
		});

		// Task location index: built once the vault is loaded. "create"
		// is registered here too, so it doesn't fire for every note of the
		// vault on startup (see Vault#on("create")).
		this.app.workspace.onLayoutReady(() => {
			this.registerEvent(
				this.app.vault.on("create", (file) => {
					if (file instanceof TFile && file.extension === "md") void this.indexFile(file);
				}),
			);
			void this.buildTaskLocations();
		});

		// Fast path: reacts to the editor's live content without waiting
		// for the save to disk (see EDITOR_CHANGE_DEBOUNCE_MS).
		this.registerEvent(
			this.app.workspace.on("editor-change", (editor) => {
				this.scheduleEditorChangeCheck(editor);
			}),
		);
		this.register(() => {
			if (this.editorChangeDebounceTimer !== null) {
				window.clearTimeout(this.editorChangeDebounceTimer);
			}
		});

		// Play/stop badge next to the checkbox, Edit mode only
		// (CodeMirror). The per-second tick only fires if there's an
		// active session, to avoid wasted work when nothing is running.
		const inlineControlDeps = {
			getActiveEntry: () => this.trackingEngine.getActiveEntry(),
			getAccumulatedMs: (taskId: string) => this.trackingEngine.getAccumulatedMs(taskId),
			isInTrackingFolders: (filePath: string) => this.isInTrackingFolders(filePath),
			bus: this.inlineControlsBus,
			onStart: (taskId: string, taskText: string, filePath: string) =>
				void this.handleInlineStart(taskId, taskText, filePath),
			onStop: () => void this.handleInlineStop(),
		};
		this.registerEditorExtension(createInlineTaskControlExtension(inlineControlDeps));
		this.registerInterval(
			window.setInterval(() => {
				if (this.trackingEngine.getActiveEntry()) this.inlineControlsBus.notify();
			}, 1000),
		);

		this.addCommand({
			id: "start-tracking-current-task",
			name: t("cmd.start"),
			editorCallback: (editor: Editor, ctx: MarkdownView | MarkdownFileInfo) =>
				this.startTrackingFromCursor(editor, ctx),
		});

		this.addCommand({
			id: "stop-active-tracking",
			name: t("cmd.stop"),
			callback: async () => {
				const stopped = await this.stopActiveTracking();
				if (!stopped) {
					new Notice(t("notice.noActiveSession"));
				}
				this.statusBarWidget.refresh();
				this.refreshLogViews();
				this.notifyTrackingChanged();
			},
		});

		this.addCommand({
			id: "open-time-log-panel",
			name: t("cmd.openLog"),
			callback: () => this.activateLogView(),
		});

		this.addCommand({
			id: "open-dashboard-view",
			name: t("cmd.openDashboard"),
			callback: () => this.activateMainTabView(DASHBOARD_VIEW_TYPE),
		});

		this.addCommand({
			id: "open-performance-view",
			name: t("cmd.openPerformance"),
			callback: () => this.activateMainTabView(PERFORMANCE_VIEW_TYPE),
		});

		this.addCommand({
			id: "export-time-entries",
			name: t("cmd.export"),
			callback: () => {
				new ExportModal(
					this.app,
					this.pluginState.settings.toggl,
					(email) => this.saveTogglEmail(email),
					(value) => this.saveTogglIncludeProjectClient(value),
					this.pluginState.settings.clockify,
					(email) => this.saveClockifyEmail(email),
					(value) => this.saveClockifyIncludeProject(value),
					(value) => this.saveClockifyIncludeClient(value),
					(fromValue, toValue, format) => {
						void this.runExport(fromValue, toValue, format);
					},
					() => this.store.isNewerFormat(),
					(fromValue, toValue) => {
						const { fromMs, toMs } = rangeToMs(fromValue, toValue);
						return this.exportManager.getExportWarnings(this.trackingEngine.getEntries(), fromMs, toMs);
					},
				).open();
			},
		});

		const active = this.trackingEngine.getActiveEntry();
		if (active) {
			new RecoveryModal(
				this.app,
				active,
				() => {
					void this.stopActiveTracking().then(() => {
						this.statusBarWidget.refresh();
						this.refreshLogViews();
						this.notifyTrackingChanged();
					});
				},
				() => {
					this.statusBarWidget.refresh();
				},
			).open();
		}
	}

	onunload() {
		document.body.classList.remove(...TASKID_FORMAT_BODY_CLASSES);
	}

	// Obsidian calls this when data.json changes outside this device
	// (Obsidian Sync delivering another machine's changes, or a manual edit
	// of the file). It only re-reads and refreshes the UI: observing an
	// external change never justifies a save, and a re-read can neither
	// create nor stop a timer — the active timer is still, as always,
	// whichever session with end === null the disk reports.
	async onExternalSettingsChange(): Promise<void> {
		await this.store.reload();
		this.applyTaskIdFormatClass();
		this.checkNewerDataFormat();
		this.checkDataFormat();
		this.statusBarWidget.refresh();
		this.refreshLogViews();
		this.notifyTrackingChanged();
	}

	// Data written by a plugin version with a newer data format (see
	// StateStore.ts#isNewerFormat). Persistent notice (stays until
	// clicked), once per session.
	private checkNewerDataFormat(): void {
		if (!this.store.isNewerFormat() || this.newerFormatNoticeShown) return;
		this.newerFormatNoticeShown = true;
		new Notice(t("notice.newerFormat"), 0);
	}

	// With data from a newer format the export would come out incomplete
	// (whatever this version doesn't know is left out), so it's blocked.
	// The export modal and the "Export all" row in Settings already show
	// the lock and disable themselves; this is only the last check right
	// before writing, for newer data arriving through Sync in between.
	private isExportBlocked(): boolean {
		if (!this.store.isNewerFormat()) return false;
		new Notice(t("export.newerFormat"));
		return true;
	}

	// Format-1 data on disk (see core/ClientMigration.ts). It is migrated
	// in memory on every read and persisted on the next real save, so
	// nothing is written here. Two cases:
	// - This device already saw format 2: an older plugin version on
	//   another device overwrote the data, dropping the clients list and
	//   each task's client. The migration recovers clients from the
	//   projects' frozen client text; changes made since are lost. Never
	//   silent: persistent notice, once per session.
	// - First time: notice once per device, with the merged names, and a
	//   reminder to update every device.
	private checkDataFormat(): void {
		const stored = this.store.getStoredFormat();
		if (stored >= DATA_FORMAT_VERSION) {
			this.markFormatSeen(stored);
			return;
		}
		if (this.store.isFreshInstall()) return;
		const seen = Number(this.loadLocalFlag(FORMAT_SEEN_KEY) ?? "1");
		if (seen >= DATA_FORMAT_VERSION) {
			if (this.overwrittenNoticeShown) return;
			this.overwrittenNoticeShown = true;
			new Notice(noticeFragment(t("notice.dataOverwrittenByOlderVersion")), 0);
			return;
		}
		if (this.loadLocalFlag(MIGRATION_NOTICE_KEY) === MIGRATION_NOTICE_ID) return;
		this.saveLocalFlag(MIGRATION_NOTICE_KEY, MIGRATION_NOTICE_ID);
		new Notice(this.migrationNoticeText(this.store.getLastMigration()), 0);
	}

	// The message's paragraphs, then the merged names, one line each, so a
	// long list stays readable. The names keep their spaces inside the
	// quotes (see visibleSpaces), so a merge that only differed in spaces
	// is visible. A long list scrolls inside the notice instead of running
	// off the screen.
	private migrationNoticeText(report: MigrationReport | null): DocumentFragment {
		const fusions = [
			...(report?.clientFusions ?? []).map((f) => ({ ...f, kind: t("notice.migrationClient") })),
			...(report?.projectFusions ?? []).map((f) => ({ ...f, kind: t("notice.migrationProject") })),
		];
		const fragment = noticeFragment(t("notice.migrationDone"));
		if (fusions.length > 0) {
			const block = fragment.createDiv({ cls: "task-time-tracker-notice-paragraph" });
			block.createDiv({ text: t("notice.migrationMerged") });
			const quote = (name: string) => t("notice.migrationQuoted", { name: visibleSpaces(name) });
			const list = block.createDiv({ cls: "task-time-tracker-notice-fusions" });
			for (const fusion of fusions) {
				list.createDiv({ text: `• ${fusion.kind} ${quote(fusion.kept)} ← ${fusion.merged.map(quote).join(", ")}` });
			}
		}
		return fragment;
	}

	private markFormatSeen(format: number): void {
		const seen = Number(this.loadLocalFlag(FORMAT_SEEN_KEY) ?? "1");
		if (format > seen) this.saveLocalFlag(FORMAT_SEEN_KEY, String(format));
	}

	// Never overwrites an existing copy: the first one holds the data as
	// it was before any migration. A failure doesn't block the save (the
	// user could not do anything about it), it's only logged.
	private async writeMigrationBackup(raw: unknown): Promise<void> {
		const path = `${this.manifest.dir ?? ""}/${MIGRATION_BACKUP_FILE}`;
		try {
			if (await this.app.vault.adapter.exists(path)) return;
			await this.app.vault.adapter.write(path, JSON.stringify(raw, null, "\t"));
		} catch (error) {
			console.warn("Task Time Tracker: could not write the migration backup", error);
		}
	}

	// Device-local flags. App#loadLocalStorage/saveLocalStorage would be
	// the vault-scoped API, but it needs Obsidian 1.8.7 and minAppVersion
	// is lower, so window.localStorage is used with the vault name in the
	// key. Failures are harmless: at worst the heads-up shows again.
	private loadLocalFlag(key: string): string | null {
		try {
			return window.localStorage.getItem(`${key}:${this.app.vault.getName()}`);
		} catch {
			return null;
		}
	}

	private saveLocalFlag(key: string, value: string): void {
		try {
			window.localStorage.setItem(`${key}:${this.app.vault.getName()}`, value);
		} catch (error) {
			console.warn("Task Time Tracker: could not save a local flag", error);
		}
	}

	// Fase 7 — aplica (o retira) la clase en document.body que activa el
	// CSS correspondiente en styles.css (ver ajuste "Formato del id de
	// tarea" en SettingsTab.ts). "normal" no lleva clase: es el
	// comportamiento por defecto de Dataview, sin CSS del plugin.
	applyTaskIdFormatClass(): void {
		document.body.classList.remove(...TASKID_FORMAT_BODY_CLASSES);
		const format = this.pluginState.settings.taskIdFormat;
		if (format === "reduced") document.body.classList.add("task-time-tracker-taskid-reduced");
		else if (format === "hidden") document.body.classList.add("task-time-tracker-taskid-hidden");
	}

	private async startTrackingFromCursor(editor: Editor, ctx: MarkdownView | MarkdownFileInfo): Promise<void> {
		const cursor = editor.getCursor();
		const line = editor.getLine(cursor.line);
		const taskText = parseCheckboxLine(line);
		if (taskText === null) {
			new Notice(t("notice.notATask"));
			return;
		}

		if (isClosedCheckboxState(extractCheckboxState(line))) {
			new Notice(t("notice.taskClosed"));
			return;
		}

		// Checked before writing the tt-id: outside Tracking folders the
		// note is not touched at all.
		const filePath = ctx.file?.path ?? "";
		if (!this.isInTrackingFolders(filePath)) {
			new Notice(t("notice.outsideTrackingFolders"));
			return;
		}

		const { taskId, updatedLine } = ensureTaskId(line);
		if (updatedLine !== line) {
			editor.setLine(cursor.line, updatedLine);
		}

		const result = await this.trackingEngine.start(taskId, taskText, filePath);
		if (result === "already-active") {
			new Notice(t("notice.alreadyTracking"));
			return;
		}

		this.statusBarWidget.refresh();
		this.refreshLogViews();
		this.notifyTrackingChanged();
	}

	// Fallback for files not open in any editor: vault.on("modify") fires
	// just the same (Obsidian already wrote the file to disk), so
	// reading it from the vault is enough. Also the general path that
	// keeps the Historial panel's checkbox state (closed/reopened) in
	// sync with a note edited directly, outside the panel — see
	// refreshLogViewsIfTracked().
	private async handleFileModified(file: TAbstractFile): Promise<void> {
		if (!(file instanceof TFile) || file.extension !== "md") return;

		// The location index always follows the note (a task cut from one
		// note and pasted in another changes its folder project).
		const content = await this.app.vault.cachedRead(file);
		if (this.taskLocations.setFile(file.path, taskIdsIn(content))) this.onTaskLocationsChanged();

		const hasActive = this.trackingEngine.getActiveEntry() !== null;
		const panelOpen = this.hasTimeLogViewOpen();
		if (!hasActive && !panelOpen) return;

		if (hasActive) await this.stopIfActiveTaskClosedIn(content);
		if (panelOpen) this.refreshLogViewsIfTracked(content);
	}

	// Short debounce: every keystroke reschedules the check, so the
	// content is only evaluated once the user stops typing on that line
	// for EDITOR_CHANGE_DEBOUNCE_MS. A transient "[x]"/"[-]" state
	// mid-edit never gets evaluated if it's corrected before the delay
	// expires. Same dual purpose as handleFileModified above (auto-stop +
	// keeping the panel in sync), just on the fast path for a note that's
	// open in an editor, without waiting for the editor's own save-to-
	// disk debounce.
	private scheduleEditorChangeCheck(editor: Editor): void {
		if (!this.trackingEngine.getActiveEntry() && !this.hasTimeLogViewOpen()) return;

		if (this.editorChangeDebounceTimer !== null) {
			window.clearTimeout(this.editorChangeDebounceTimer);
		}
		this.editorChangeDebounceTimer = window.setTimeout(() => {
			this.editorChangeDebounceTimer = null;
			const content = editor.getValue();
			if (this.trackingEngine.getActiveEntry()) void this.stopIfActiveTaskClosedIn(content);
			if (this.hasTimeLogViewOpen()) this.refreshLogViewsIfTracked(content);
		}, EDITOR_CHANGE_DEBOUNCE_MS);
	}

	// Looks for the active session's line by its tt-id in the given
	// content (from a live editor or a file read from the vault) and, if
	// its checkbox is closed, stops tracking the same as a manual "Stop
	// tracking".
	private async stopIfActiveTaskClosedIn(content: string): Promise<void> {
		const active = this.trackingEngine.getActiveEntry();
		if (!active) return;

		for (const line of content.split("\n")) {
			if (extractTaskId(line) !== active.taskId) continue;
			if (isClosedCheckboxState(extractCheckboxState(line))) {
				await this.stopActiveTracking();
				this.statusBarWidget.refresh();
				this.refreshLogViews();
				this.notifyTrackingChanged();
			}
			return;
		}
	}

	private hasTimeLogViewOpen(): boolean {
		return this.app.workspace.getLeavesOfType(TIME_LOG_VIEW_TYPE).length > 0;
	}

	// Keeps the Historial panel reacting live to a checkbox toggled
	// (closed OR reopened) directly in a note, outside the panel — e.g.
	// unchecking a task the panel still shows as closed. Cheap discard
	// first (no "[tt-id::" substring at all) before the line-by-line scan,
	// so an edit to a note with no tracked task never reaches
	// refreshLogViews(); note content check only runs against the ids this
	// device already has history for, not the whole vault.
	private refreshLogViewsIfTracked(content: string): void {
		if (!content.includes("[tt-id::")) return;

		const trackedIds = new Set(this.trackingEngine.getEntries().map((entry) => entry.taskId));
		if (trackedIds.size === 0) return;

		for (const line of content.split("\n")) {
			const taskId = extractTaskId(line);
			if (taskId && trackedIds.has(taskId)) {
				this.refreshLogViews();
				return;
			}
		}
	}

	// Inline control: starts/stops tracking from the play/stop badge
	// next to the checkbox (Edit mode). The control itself
	// (InlineTaskControlExtension) already made sure the line has a
	// tt-id before calling here; this function only moves
	// TrackingEngine's state, same as the command.
	private async handleInlineStart(taskId: string, taskText: string, filePath: string): Promise<void> {
		const result = await this.trackingEngine.start(taskId, taskText, filePath);
		if (result !== "started") return;
		this.statusBarWidget.refresh();
		this.refreshLogViews();
		this.notifyTrackingChanged();
	}

	private async handleInlineStop(): Promise<void> {
		const stopped = await this.stopActiveTracking();
		if (!stopped) return;
		this.statusBarWidget.refresh();
		this.refreshLogViews();
		this.notifyTrackingChanged();
	}

	// "Retomar tracking de una tarea ya registrada" — starts a new
	// session for a tt-id that already has history, from its card's play
	// button in the Historial. Reads the source note but never writes it
	// (unlike startTrackingFromCursor/handleInlineStart). If the task's
	// line is still in the vault, the new TimeEntry stores its CURRENT
	// text and location (resolvePreferring: the latest session's note
	// first, same as the card's title and note icon) — so a task renamed
	// in its note is saved, and searchable, under its new name. If the
	// line is gone (note deleted, or no longer a checkbox), it falls back
	// to the latest session's snapshot, as before. Never reopens the
	// previous session — trackingEngine.start() always creates a new entry.
	private async resumeTracking(taskId: string): Promise<void> {
		const taskEntries = this.trackingEngine.getEntries().filter((entry) => entry.taskId === taskId);
		if (taskEntries.length === 0) return;
		const mostRecent = taskEntries.reduce((latest, entry) => (entry.start > latest.start ? entry : latest));

		const resolved = await this.taskIdentifier.resolvePreferring(taskId, mostRecent.filePath);
		const liveText = resolved ? parseCheckboxLine(resolved.lineText) : null;
		const taskText = liveText ?? mostRecent.taskText;
		const filePath = liveText !== null && resolved ? resolved.filePath : mostRecent.filePath;

		const result = await this.trackingEngine.start(taskId, taskText, filePath);
		if (result !== "started") return;

		this.statusBarWidget.refresh();
		this.refreshLogViews();
		this.notifyTrackingChanged();
	}

	// Single point where the active session closes and the TimeEntry is
	// saved: every stop flow (command, RecoveryModal, inline control,
	// auto-stop on closing the checkbox in stopIfActiveTaskClosedIn)
	// goes through here instead of calling trackingEngine.stop() on its
	// own, so the tt-id's repositioning (see repositionTaskId() in
	// TaskIdentifier.ts) is always applied in the same place. Covers the
	// case where the task was hand-edited while running and the tt-id
	// ended up misplaced — the fix applied when tracking starts doesn't
	// reach a later edit made while it's running.
	private async stopActiveTracking(): Promise<TimeEntry | null> {
		const stopped = await this.trackingEngine.stop();
		if (stopped) {
			await this.taskIdentifier.repositionTaskId(stopped.taskId);
		}
		return stopped;
	}

	// Notifies the already-mounted inline controls (icon next to the
	// checkbox) that the tracking state changed, so they update
	// icon/badge without waiting for the 1s tick. No need to force a
	// rebuild of CodeMirror's decorations: every already-mounted widget
	// is subscribed to this bus and redraws itself (see
	// InlineTaskControlExtension.ts).
	private notifyTrackingChanged(): void {
		this.inlineControlsBus.notify();
	}

	private async runExport(fromValue: string, toValue: string, format: ExportFormat): Promise<void> {
		const { fromMs, toMs } = rangeToMs(fromValue, toValue);
		const exportsFolder = this.pluginState.settings.exportsFolder;
		if (this.isExportBlocked()) return;

		try {
			let filePath: string;
			if (format === "toggl") {
				filePath = await this.exportManager.exportToTogglCsv(
					this.trackingEngine.getEntries(),
					fromMs,
					toMs,
					this.pluginState.settings.toggl,
					exportsFolder,
				);
			} else if (format === "clockify") {
				filePath = await this.exportManager.exportToClockifyCsv(
					this.trackingEngine.getEntries(),
					fromMs,
					toMs,
					this.pluginState.settings.clockify,
					exportsFolder,
				);
			} else {
				filePath = await this.exportManager.exportToCsv(this.trackingEngine.getEntries(), fromMs, toMs, exportsFolder);
			}
			new Notice(t("notice.exportSuccess", { filePath }));
		} catch (error) {
			console.error("Task Time Tracker: error exportando a CSV", error);
			new Notice(t("notice.exportError"));
		}
	}

	// Settings' "Export all" button: general good practice before an
	// uninstall, since the Obsidian API doesn't let you intercept the
	// exact moment a user uninstalls a plugin (there's no technical way
	// to be warned "just before"). Same path as runExport() with the
	// generic CSV format and the full range precomputed (from the first
	// session to now) — no modal, no range or format selection, one
	// click. The active session (if there is one) is left out just like
	// in any other export: exportToCsv() already filters by
	// entry.end !== null.
	async exportAllEntriesToCsv(): Promise<void> {
		if (this.isExportBlocked()) return;
		const entries = this.trackingEngine.getEntries();
		if (entries.length === 0) {
			new Notice(t("notice.noSessionsYet"));
			return;
		}

		const fromMs = Math.min(...entries.map((entry) => entry.start));
		const toMs = Date.now();

		try {
			const filePath = await this.exportManager.exportToCsv(
				entries,
				fromMs,
				toMs,
				this.pluginState.settings.exportsFolder,
			);
			new Notice(t("notice.exportSuccess", { filePath }));
		} catch (error) {
			console.error("Task Time Tracker: error exportando a CSV", error);
			new Notice(t("notice.exportError"));
		}
	}

	// "Update tasks" button in Settings > Tasks compatibility — walks the
	// vault once, on demand, fixing tasks tracked with an older version
	// that left the tt-id behind Tasks' metadata (see appendTaskId() and
	// fixMisplacedTaskIds() in TaskIdentifier.ts, which do all the real
	// work).
	async fixMisplacedTaskIds(): Promise<void> {
		const { reviewed, fixed } = await this.taskIdentifier.fixMisplacedTaskIds();
		const params = { reviewed: String(reviewed), fixed: String(fixed) };
		new Notice(fixed > 0 ? t("notice.tasksCompatResult", params) : t("notice.tasksCompatResultNone", params));
	}

	// The export modal lets the Toggl email be filled in right there if
	// missing; on confirm, it's persisted here as the same Settings >
	// Toggl > Email setting (single source of truth), never as a value
	// exclusive to that export.
	private async saveTogglEmail(email: string): Promise<void> {
		await this.updateSettings((settings) => {
			settings.toggl.email = email;
		});
	}

	// Export modal's "Include Project and Client" checkbox: same source
	// of truth as Settings > Toggl (see SettingsTab.ts), persisted
	// instantly on check/uncheck, not on confirming the export (unlike
	// the email, it has no invalid intermediate state to protect).
	private async saveTogglIncludeProjectClient(value: boolean): Promise<void> {
		await this.updateSettings((settings) => {
			settings.toggl.includeProjectClient = value;
		});
	}

	// Same pattern as saveTogglEmail: the export modal persists the
	// Clockify email typed right there, as the same Settings > Clockify
	// > Email setting (single source of truth).
	private async saveClockifyEmail(email: string): Promise<void> {
		await this.updateSettings((settings) => {
			settings.clockify.email = email;
		});
	}

	// Same pattern as saveTogglIncludeProjectClient: export modal's
	// "Include Project" checkbox, same source of truth as Settings >
	// Clockify, persisted instantly. Independent of "Include Client"
	// (see saveClockifyIncludeClient) — Project isn't actually required
	// by Clockify's CSV importer (see docs/DECISIONS.md).
	private async saveClockifyIncludeProject(value: boolean): Promise<void> {
		await this.updateSettings((settings) => {
			settings.clockify.includeProject = value;
		});
	}

	// Same pattern as saveTogglIncludeProjectClient: export modal's
	// "Include Client" checkbox, same source of truth as Settings >
	// Clockify, persisted instantly.
	private async saveClockifyIncludeClient(value: boolean): Promise<void> {
		await this.updateSettings((settings) => {
			settings.clockify.includeClient = value;
		});
	}

	// The single write path for settings: applies the change to the state
	// just read from disk, so touching a setting never clobbers sessions or
	// projects created on another device.
	async updateSettings(fn: (settings: PluginSettings) => void): Promise<void> {
		await this.store.updateSettings(fn);
	}

	// Tracking folders setting (see core/TrackingFolders.ts). Only gates
	// the note's play button and the start command: the History panel's
	// play, a running session and the auto-stop on close ignore it.
	isInTrackingFolders(filePath: string): boolean {
		return isInTrackingFolders(filePath, this.pluginState.settings.trackingFolders);
	}

	// Saves the list and redraws the controls already mounted in open
	// notes (they read the list on every refresh).
	async setTrackingFolders(folders: string[]): Promise<void> {
		await this.updateSettings((settings) => {
			settings.trackingFolders = folders;
		});
		this.inlineControlsBus.notify();
	}

	// Removing a Tracking folder is never blocked: it only hides the play
	// button there. Linked project folders left outside keep their tasks'
	// project; a notice says how many, and their rows in Settings show
	// the "outside" state.
	async removeTrackingFolder(path: string): Promise<void> {
		const before = projectFoldersOutsideTracking(this.pluginState.projects, this.pluginState.settings.trackingFolders);
		await this.setTrackingFolders(this.pluginState.settings.trackingFolders.filter((folder) => folder !== path));
		const after = projectFoldersOutsideTracking(this.pluginState.projects, this.pluginState.settings.trackingFolders);
		const count = [...after].filter((id) => !before.has(id)).length;
		if (count === 0) return;
		new Notice(
			t(count === 1 ? "notice.projectFoldersOutsideSingular" : "notice.projectFoldersOutsidePlural", {
				count: String(count),
			}),
		);
	}

	// After a change in Settings > Clients & projects: the History and
	// Dashboard show the new names and effective projects right away.
	onProjectsChanged(): void {
		this.refreshLogViews();
		this.inlineControlsBus.notify();
	}

	// A folder rename/move rewrites every stored Tracking folder and
	// project folder at or below oldPath. Obsidian may report the same
	// move once per descendant folder, and another synced device runs
	// this too: the mutation re-reads data.json and only saves when a
	// stored path still starts with oldPath, so repeats are no-ops. Any
	// rename (folder or note) moves the indexed notes with it, refreshes
	// the inline controls (a note moved in or out of a Tracking folder
	// changes what they show) and queues the "now belong to" notice.
	private async handleRename(file: TAbstractFile, oldPath: string): Promise<void> {
		// The project list before this batch of moves, for the notice
		// (taken before the project folders below are rewritten).
		if (this.projectsBeforeMoves === null) this.projectsBeforeMoves = this.pluginState.projects;

		const moved = this.taskLocations.rename(oldPath, file.path);
		for (const [from, to] of moved) {
			this.pendingMoves.push({ oldPath: from, newPath: to, tasks: this.taskLocations.idsIn(to).map((taskId) => ({ taskId })) });
		}

		const state = this.pluginState;
		if (
			file instanceof TFolder &&
			(renameInFolderList(state.settings.trackingFolders, oldPath, file.path) ||
				state.projects.some((p) => p.folder !== undefined && isPathInFolder(p.folder, oldPath)))
		) {
			await this.store.apply((latest) => {
				let changed = false;
				const next = renameInFolderList(latest.settings.trackingFolders, oldPath, file.path);
				if (next) {
					latest.settings.trackingFolders = next;
					changed = true;
				}
				if (renameProjectFolders(latest.projects, oldPath, file.path)) changed = true;
				return { result: undefined, changed };
			});
		}
		this.inlineControlsBus.notify();
		this.scheduleMoveNotice();
	}

	private scheduleMoveNotice(): void {
		if (this.moveNoticeTimer !== null) window.clearTimeout(this.moveNoticeTimer);
		this.moveNoticeTimer = window.setTimeout(() => {
			this.moveNoticeTimer = null;
			this.flushMoveNotice();
		}, MOVE_NOTICE_DELAY_MS);
	}

	// Best effort (J4): only moves made inside Obsidian are seen; moves
	// made elsewhere still get the right project, just without a notice.
	private flushMoveNotice(): void {
		const before = this.projectsBeforeMoves;
		const moves = this.pendingMoves;
		this.projectsBeforeMoves = null;
		this.pendingMoves = [];
		if (!before || moves.length === 0) return;

		const state = this.pluginState;
		for (const move of moves) {
			for (const task of move.tasks) task.manualProjectId = state.taskProjects[task.taskId];
		}
		const changes = computeMoveChanges(before, state.projects, moves);
		for (const [project, count] of changes) {
			const params = { count: String(count), project: project?.name ?? "" };
			if (project) {
				new Notice(t(count === 1 ? "notice.tasksNowInProjectSingular" : "notice.tasksNowInProjectPlural", params));
			} else {
				new Notice(t(count === 1 ? "notice.tasksNoProjectSingular" : "notice.tasksNoProjectPlural", params));
			}
		}
		this.onTaskLocationsChanged();
	}

	// The task's current note: from the location index, else (note
	// deleted, index not built yet) the latest session's note.
	private locateTask(taskId: string): string | null {
		return this.taskLocations.locate(taskId, this.latestSessionPath(taskId));
	}

	private latestSessionPath(taskId: string): string | null {
		const state = this.pluginState;
		if (this.latestPathsCache?.state !== state) {
			const latest = new Map<string, TimeEntry>();
			for (const entry of state.entries) {
				const current = latest.get(entry.taskId);
				if (!current || entry.start > current.start) latest.set(entry.taskId, entry);
			}
			this.latestPathsCache = {
				state,
				paths: new Map([...latest].map(([id, entry]) => [id, entry.filePath])),
			};
		}
		return this.latestPathsCache.paths.get(taskId) || null;
	}

	// One pass over the vault's notes when the layout is ready, in
	// batches. Only notes with a tt-id end up in the index. Until it is
	// ready, each task uses its latest session's note.
	private async buildTaskLocations(): Promise<void> {
		const files = this.app.vault.getMarkdownFiles();
		for (let i = 0; i < files.length; i++) {
			const file = files[i];
			if (file) await this.indexFile(file, false);
			if (i % INDEX_BATCH_SIZE === INDEX_BATCH_SIZE - 1) await new Promise((resolve) => window.setTimeout(resolve, 0));
		}
		this.taskLocations.markReady();
		this.onTaskLocationsChanged();
	}

	private async indexFile(file: TFile, notify = true): Promise<void> {
		const content = await this.app.vault.cachedRead(file);
		if (this.taskLocations.setFile(file.path, taskIdsIn(content)) && notify) this.onTaskLocationsChanged();
	}

	// A task changed notes: its effective project may have changed.
	private onTaskLocationsChanged(): void {
		if (this.taskLocations.isReady()) this.refreshLogViews();
	}

	// Historial panel: inline editing of a closed session's start/end.
	// The overlap warning with another session is computed live on
	// TimeLogView's side while editing, not here — saving is never
	// blocked by it.
	//
	// Handled here, via StateStore, instead of adding methods to
	// TrackingEngine — its responsibility is still only the active timer.
	// The session is looked up in the state just read from disk, so the
	// rest of the history (including anything that arrived by sync from
	// another device) is left untouched.
	async updateEntryTimes(entryId: string, start: number, end: number): Promise<EntryUpdateResult> {
		if (end <= start) return { ok: false, error: "invalid-range" };

		const result = await this.store.apply<EntryUpdateResult>((state) => {
			const entry = state.entries.find((e) => e.id === entryId);
			if (!entry || entry.end === null) {
				return { result: { ok: false, error: "not-found" }, changed: false };
			}
			entry.start = start;
			entry.end = end;
			return { result: { ok: true } };
		});
		if (!result.ok) return result;

		this.refreshLogViews();
		this.notifyTrackingChanged();
		return result;
	}

	// Historial panel: permanent deletion of a closed session (the
	// confirmation lives in the UI, here it's already assumed confirmed).
	async deleteEntry(entryId: string): Promise<void> {
		const deleted = await this.store.deleteEntry(entryId);
		if (!deleted) return;
		this.refreshLogViews();
		this.notifyTrackingChanged();
	}

	// Historial panel: deleting a whole task, its entire history by
	// tt-id (including sessions from other notes if the id is
	// duplicated — same criterion of treating duplicates as the same
	// task). Never touches the note: whatever [tt-id:: ...] is left on
	// the task's line is left intact and orphaned on purpose; if the
	// user tracks that line again, it simply starts a new history under
	// the same id. Blocked while that task has the active session (the
	// confirmation lives in the UI, here it's already assumed confirmed
	// except for this block).
	async deleteTask(taskId: string): Promise<DeleteTaskResult> {
		// The active-session guard is re-evaluated against the latest state
		// from disk: the task may be running on another device.
		const result = await this.store.apply<DeleteTaskResult>((state) => {
			const active = state.entries.find((e) => e.end === null) ?? null;
			if (active?.taskId === taskId) {
				return { result: { ok: false, error: "active" }, changed: false };
			}
			let removed = 0;
			for (let i = state.entries.length - 1; i >= 0; i--) {
				if (state.entries[i]?.taskId === taskId) {
					state.entries.splice(i, 1);
					removed++;
				}
			}
			return { result: { ok: true }, changed: removed > 0 };
		});
		if (!result.ok) return result;

		this.refreshLogViews();
		this.notifyTrackingChanged();
		return result;
	}

	// Public: also called by ProjectsSection.ts (via SettingsTab.ts)
	// after deleting a project, so the Historial cards that had it
	// assigned drop the Project/Client row without waiting for an
	// external panel refresh.
	refreshLogViews(): void {
		for (const leaf of this.app.workspace.getLeavesOfType(TIME_LOG_VIEW_TYPE)) {
			if (leaf.view instanceof TimeLogView) leaf.view.refresh();
		}
		for (const leaf of this.app.workspace.getLeavesOfType(DASHBOARD_VIEW_TYPE)) {
			if (leaf.view instanceof DashboardView) leaf.view.refresh();
		}
		for (const leaf of this.app.workspace.getLeavesOfType(PERFORMANCE_VIEW_TYPE)) {
			if (leaf.view instanceof PerformanceView) leaf.view.refresh();
		}
	}

	// The location (sidebar/tab) is only decided when creating a new
	// leaf; an already-open panel is revealed where it already was,
	// without moving it (see SettingsTab.ts). Returns the opened view (or
	// null if a leaf couldn't be obtained) so callers that need to act on
	// it afterward — see handleStatusBarClick() — don't have to re-look it
	// up themselves.
	private async activateLogView(): Promise<TimeLogView | null> {
		const existing = this.app.workspace.getLeavesOfType(TIME_LOG_VIEW_TYPE);
		if (existing[0]) {
			await this.app.workspace.revealLeaf(existing[0]);
			return existing[0].view instanceof TimeLogView ? existing[0].view : null;
		}

		const leaf: WorkspaceLeaf | null =
			this.pluginState.settings.logViewLocation === "tab"
				? this.app.workspace.getLeaf("tab")
				: this.app.workspace.getRightLeaf(false);
		if (!leaf) return null;
		await leaf.setViewState({ type: TIME_LOG_VIEW_TYPE, active: true });
		await this.app.workspace.revealLeaf(leaf);
		return leaf.view instanceof TimeLogView ? leaf.view : null;
	}

	// Status bar footer click (see "Footer de status"): always opens the
	// Historial panel AND navigates it to today's Day view, with or
	// without an active session — no longer conditional on tracking being
	// active. If a session IS active, it also scrolls/flashes that task's
	// row — same destination as the "go to Today" indicator on that
	// task's card elsewhere in the panel (see
	// TimeLogView.ts#navigateToTrackedTask); with none active, taskId is
	// null and there's simply nothing to highlight once there.
	private async handleStatusBarClick(): Promise<void> {
		const view = await this.activateLogView();
		const active = this.trackingEngine.getActiveEntry();
		if (view) view.navigateToTrackedTask(active ? active.taskId : null);
	}

	// Dashboard and Performance — always in a tab of the main workspace,
	// no location setting (unlike the Historial): they aren't sidebar-style
	// quick lookup panels, but full-screen views.
	private async activateMainTabView(type: string): Promise<void> {
		const existing = this.app.workspace.getLeavesOfType(type);
		if (existing[0]) {
			await this.app.workspace.revealLeaf(existing[0]);
			return;
		}

		const leaf = this.app.workspace.getLeaf("tab");
		if (!leaf) return;
		await leaf.setViewState({ type, active: true });
		await this.app.workspace.revealLeaf(leaf);
	}
}
