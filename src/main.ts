import { Modal, Notice, Plugin, TFile, normalizePath } from 'obsidian';
import type { SponsorsManager } from './license/index';
import { WHAT_PRO_TITLE, createGitHubSponsors } from './license/github-obsidian';
import { setupHello, type HelloController } from './hello/index';
import {
	buildOkrTrackerReport,
	type OkrSourceNote,
	type OkrTrackerReport,
} from './engine';
import { BasesOkrTrackerModal, renderOkrTrackerReport } from './modal';
import {
	bindPro,
	bindWhatPro,
	EXECUTIVE_EXPORT_PRO_LEAD,
	isPro,
	openUpgradePage,
	proNotice,
	resetPro,
	SPONSORS,
	UPGRADE_COMMAND_ID,
	UPGRADE_COMMAND_NAME,
} from './pro';
import {
	BasesOkrTrackerSettingTab,
	DEFAULT_SETTINGS,
	normalizeSettings,
	type BasesOkrTrackerSettings,
} from './settings';
import { openWhatPro } from './what-pro';
import whatsNew from './whats-new.json';

const PRO_TICK_MS = 60 * 60 * 1000;

export default class BasesOkrTrackerPlugin extends Plugin {
	settings: BasesOkrTrackerSettings = { ...DEFAULT_SETTINGS };
	pro: SponsorsManager | null = null;
	hello: HelloController | null = null;
	private settingTab: BasesOkrTrackerSettingTab | null = null;
	readonly openModals = new Set<Modal>();

	async onload(): Promise<void> {
		this.hello = setupHello(this, whatsNew);
		await this.loadSettings();

		const pro = createGitHubSponsors(this.app, this.manifest.id, SPONSORS, this);
		pro.init();
		this.pro = pro;
		bindPro(pro);
		bindWhatPro(() => this.openWhatPro());
		this.register(
			pro.onChange(() => {
				this.settingTab?.update();
			}),
		);

		this.settingTab = new BasesOkrTrackerSettingTab(this.app, this);
		this.addSettingTab(this.settingTab);

		this.addRibbonIcon('target', 'Open OKR tracker dashboard', () => {
			this.openOkrModal();
		});

		this.addCommand({
			id: 'open-okr-tracker',
			name: 'Open OKR tracker dashboard',
			callback: () => {
				this.openOkrModal();
			},
		});

		this.addCommand({
			id: 'copy-okr-summary',
			name: 'Copy OKR Markdown summary',
			callback: () => {
				void this.copyCurrentReportMarkdown();
			},
		});

		this.addCommand({
			id: 'export-okr-executive-report',
			name: 'Export executive OKR CSV and report to vault',
			callback: () => {
				void this.exportExecutiveReportToVault();
			},
		});

		this.addCommand({
			id: UPGRADE_COMMAND_ID,
			name: UPGRADE_COMMAND_NAME,
			callback: () => {
				openUpgradePage('command');
			},
		});

		this.addCommand({
			id: 'what-pro-adds',
			name: WHAT_PRO_TITLE,
			callback: () => {
				this.openWhatPro();
			},
		});

		this.registerMarkdownCodeBlockProcessor('bases-okr-tracker', async (source, el) => {
			const report = await this.evaluateCurrentVault(source.trim() || undefined);
			renderOkrTrackerReport(el, report);
		});

		this.registerInterval(
			window.setInterval(() => {
				void this.pro?.refresh();
			}, PRO_TICK_MS),
		);
	}

	onunload(): void {
		for (const modal of [...this.openModals]) {
			modal.close();
		}
		this.openModals.clear();
		resetPro();
		this.pro = null;
		this.hello = null;
		this.settingTab = null;
	}

	openWhatPro(): void {
		const modal = openWhatPro(this.app, this.pro, this.manifest.id, this.manifest.name);
		this.openModals.add(modal);
	}

	openOkrModal(): void {
		const modal = new BasesOkrTrackerModal(this.app, this);
		modal.open();
	}

	async collectOkrNotes(): Promise<OkrSourceNote[]> {
		const files = this.app.vault.getMarkdownFiles();
		const notes: OkrSourceNote[] = [];
		for (const file of files) {
			const cache = this.app.metadataCache.getFileCache(file);
			const fm = (cache?.frontmatter ?? {}) as Record<string, unknown>;
			const fmTags = Array.isArray(fm.tags)
				? fm.tags.map((t) => String(t).replace(/^#/, ''))
				: typeof fm.tags === 'string'
					? [fm.tags.replace(/^#/, '')]
					: [];
			const inlineTags = (cache?.tags ?? []).map((t) => t.tag.replace(/^#/, ''));
			let body = '';
			try {
				body = await this.app.vault.cachedRead(file);
			} catch {
				body = '';
			}
			const folder = file.path.includes('/')
				? file.path.slice(0, file.path.lastIndexOf('/'))
				: '';

			notes.push({
				path: file.path,
				title: file.basename,
				folder,
				tags: [...new Set([...fmTags, ...inlineTags])],
				properties: fm,
				body,
			});
		}
		return notes;
	}

	async evaluateCurrentVault(baseYaml?: string): Promise<OkrTrackerReport> {
		const notes = await this.collectOkrNotes();
		return buildOkrTrackerReport({
			notes,
			baseYaml,
			scopeFolder: this.settings.scopeFolder,
			scopeTag: this.settings.scopeTag,
			quarterFilter: this.settings.activeQuarter,
			quarterElapsedPercent: this.settings.quarterElapsedPercent,
			isPro: isPro(),
		});
	}

	async bumpKeyResultProgress(notePath: string): Promise<void> {
		const file = this.app.vault.getAbstractFileByPath(notePath);
		if (!(file instanceof TFile)) return;
		await this.app.fileManager.processFrontMatter(file, (fm: Record<string, unknown>) => {
			const start = Number(fm.start ?? fm.start_value ?? 0);
			const target = Number(fm.target ?? fm.target_value ?? 100);
			const current = Number(fm.current ?? fm.current_value ?? start);
			const step = Math.max(1, Math.round(Math.abs(target - start) * 0.1));
			const direction = typeof fm.direction === 'string' ? fm.direction.toLowerCase() : 'increase';
			if (direction === 'decrease') {
				fm.current = Math.max(target, current - step);
			} else {
				fm.current = Math.min(target, current + step);
			}
		});
		new Notice('Updated key result progress by 10 percent.');
	}

	async copyCurrentReportMarkdown(): Promise<void> {
		const report = await this.evaluateCurrentVault();
		try {
			await navigator.clipboard.writeText(report.markdownSummary);
			new Notice('Copied OKR Markdown summary to clipboard.');
		} catch {
			new Notice('Could not copy OKR Markdown summary to clipboard.');
		}
	}

	async exportExecutiveReportToVault(): Promise<void> {
		if (!isPro()) {
			proNotice(EXECUTIVE_EXPORT_PRO_LEAD);
			return;
		}
		const report = await this.evaluateCurrentVault();
		const folder = normalizePath(this.settings.exportFolder || DEFAULT_SETTINGS.exportFolder);
		if (!this.app.vault.getAbstractFileByPath(folder)) {
			await this.app.vault.createFolder(folder);
		}
		const stamp = report.activeQuarter.replace(/[^A-Za-z0-9_-]+/g, '-');
		const mdPath = normalizePath(`${folder}/okr-executive-${stamp}.md`);
		const csvPath = normalizePath(`${folder}/okr-scorecard-${stamp}.csv`);

		const existingMd = this.app.vault.getAbstractFileByPath(mdPath);
		if (existingMd instanceof TFile) {
			await this.app.vault.modify(existingMd, report.executiveMarkdown);
		} else {
			await this.app.vault.create(mdPath, report.executiveMarkdown);
		}

		const existingCsv = this.app.vault.getAbstractFileByPath(csvPath);
		if (existingCsv instanceof TFile) {
			await this.app.vault.modify(existingCsv, report.csvContent);
		} else {
			await this.app.vault.create(csvPath, report.csvContent);
		}

		new Notice(`Exported executive OKR report and CSV to ${folder}.`);
	}

	async loadSettings(): Promise<void> {
		const saved = (await this.loadData()) as Partial<BasesOkrTrackerSettings> | null;
		this.settings = normalizeSettings(saved);
	}

	async saveSettings(): Promise<void> {
		await this.saveData(this.settings);
	}
}

export const NOTEMODS_TIER2_META = { cutoff: '2026-12-04T00:00:00Z', oneTimeTier: 690565, monthlyTier: 690564, oneTimeUsd: 29, monthlyUsd: 9 };
