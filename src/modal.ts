import { Modal, type App } from 'obsidian';
import { filterObjectivesByStatus, type ConfidenceStatus, type OkrTrackerReport } from './engine';
import type BasesOkrTrackerPlugin from './main';
import { isPro, MULTI_QUARTER_PRO_LEAD, proNotice, VELOCITY_PRO_LEAD } from './pro';

export interface RenderOkrOptions {
	onBumpKr?: (notePath: string) => void;
	statusFilter?: 'all' | ConfidenceStatus;
	onStatusFilterChange?: (next: 'all' | ConfidenceStatus) => void;
}

export function renderOkrTrackerReport(
	container: HTMLElement,
	report: OkrTrackerReport,
	options?: RenderOkrOptions,
): void {
	container.empty();
	const root = container.createDiv({
		cls: 'bokr-root',
		attr: { role: 'region', 'aria-label': `OKR tracker report for ${report.activeQuarter}` },
	});

	const kpis = root.createDiv({ cls: 'bokr-kpis', attr: { role: 'group', 'aria-label': 'OKR summary metrics' } });
	const cards: Array<[string, string]> = [
		['Overall progress', `${report.overallProgressPercent}%`],
		['Avg confidence', report.overallConfidence.toFixed(2)],
		['Objectives', `${report.objectiveCount} (${report.onTrackCount} ok)`],
		['At risk / off', `${report.atRiskCount + report.offTrackCount}`],
	];
	for (const [label, value] of cards) {
		const card = kpis.createDiv({ cls: 'bokr-kpi-card' });
		card.createDiv({ cls: 'bokr-kpi-label', text: label });
		card.createDiv({ cls: 'bokr-kpi-value', text: value });
	}

	if (report.truncated) {
		root.createDiv({
			cls: 'bokr-banner',
			attr: { role: 'note' },
			text: `Free view ${report.truncatedReason}. Upgrade to NoteMods Pro for 100 objectives across 12 quarters.`,
		});
	}

	root.createEl('h4', {
		cls: 'bokr-section-title',
		text: `${report.viewName} (${report.activeQuarter})`,
	});

	const activeStatus = options?.statusFilter ?? 'all';
	if (options?.onStatusFilterChange && report.objectives.length > 0) {
		const filterBar = root.createDiv({
			cls: 'bokr-filter-bar',
			attr: { role: 'group', 'aria-label': 'Filter objectives by confidence status' },
		});
		const filters: Array<['all' | ConfidenceStatus, string]> = [
			['all', `All (${report.objectiveCount})`],
			['on-track', `On track (${report.onTrackCount})`],
			['at-risk', `At risk (${report.atRiskCount})`],
			['off-track', `Off track (${report.offTrackCount})`],
		];
		for (const [key, label] of filters) {
			const chip = filterBar.createEl('button', {
				cls: key === activeStatus ? 'bokr-filter-chip is-active' : 'bokr-filter-chip',
				text: label,
				attr: { type: 'button', 'aria-pressed': key === activeStatus ? 'true' : 'false' },
			});
			chip.addEventListener('click', () => options.onStatusFilterChange?.(key));
		}
	}

	const visibleObjectives = filterObjectivesByStatus(report.objectives, activeStatus);
	root.createDiv({
		cls: 'bokr-obj-meta',
		attr: { role: 'status', 'aria-live': 'polite' },
		text: `Showing ${visibleObjectives.length} of ${report.objectives.length} objectives (${activeStatus})`,
	});

	const objList = root.createDiv({ cls: 'bokr-objective-list' });
	if (visibleObjectives.length === 0) {
		objList.createDiv({
			cls: 'bokr-obj-meta',
			text: report.objectives.length === 0
				? 'No objectives found for this quarter.'
				: 'No objectives match the selected confidence filter.',
		});
	}
	for (const obj of visibleObjectives) {
		const card = objList.createDiv({ cls: `bokr-objective-card bokr-status-${obj.status}` });
		const header = card.createDiv({ cls: 'bokr-obj-header' });
		header.createSpan({ cls: 'bokr-obj-title', text: obj.title });
		header.createSpan({
			cls: `bokr-badge bokr-badge-${obj.status}`,
			text: `${obj.progressPercent}% | conf ${obj.confidenceScore.toFixed(2)}`,
		});

		card.createDiv({
			cls: 'bokr-obj-meta',
			text: `${obj.team} | ${obj.owner} | ${obj.quarter}`,
		});

		const clampedProgress = Math.min(100, Math.max(0, obj.progressPercent));
		const bar = card.createDiv({
			cls: 'bokr-bar',
			attr: {
				role: 'progressbar',
				'aria-valuemin': '0',
				'aria-valuemax': '100',
				'aria-valuenow': String(clampedProgress),
				'aria-label': `${obj.title} progress ${clampedProgress}%`,
			},
		});
		const fill = bar.createDiv({ cls: `bokr-bar-fill bokr-fill-${obj.status}` });
		fill.style.width = `${clampedProgress}%`;

		if (obj.keyResults.length > 0) {
			const krList = card.createDiv({ cls: 'bokr-kr-list' });
			for (const kr of obj.keyResults) {
				const row = krList.createDiv({ cls: 'bokr-kr-row' });
				row.createSpan({ cls: 'bokr-kr-title', text: kr.title });
				row.createSpan({
					cls: 'bokr-kr-meta',
					text: `${kr.currentValue}/${kr.targetValue}${kr.unit ? ` ${kr.unit}` : ''} (${kr.progressPercent}%)`,
				});
				if (options?.onBumpKr && kr.sourceType === 'note') {
					const btn = row.createEl('button', {
						cls: 'bokr-bump-btn',
						text: '+10%',
						attr: {
							type: 'button',
							'aria-label': `Increase ${kr.title} progress by 10 percent`,
						},
					});
					btn.addEventListener('click', () => options.onBumpKr?.(kr.path));
				}
			}
		}
	}

	if (report.teamRollups.length > 0) {
		root.createEl('h4', { cls: 'bokr-section-title', text: 'Team alignment rollups' });
		const teamsEl = root.createDiv({ cls: 'bokr-team-list' });
		for (const team of report.teamRollups) {
			const row = teamsEl.createDiv({ cls: 'bokr-team-row' });
			row.createSpan({ cls: 'bokr-team-name', text: team.team });
			row.createSpan({
				cls: 'bokr-team-stats',
				text: `${team.objectiveCount} obj | ${team.averageProgressPercent}% | conf ${team.averageConfidence.toFixed(2)}`,
			});
		}
	}

	if (report.isPro && report.quarterTrends.length > 0) {
		root.createEl('h4', { cls: 'bokr-section-title', text: 'Quarterly velocity trend (Pro)' });
		const trendEl = root.createDiv({ cls: 'bokr-trend-list' });
		for (const q of report.quarterTrends) {
			const row = trendEl.createDiv({ cls: 'bokr-trend-row' });
			row.createSpan({ text: q.quarter });
			row.createSpan({
				text: `${q.averageProgressPercent}% avg | conf ${q.averageConfidence.toFixed(2)} (${q.objectiveCount} obj)`,
			});
		}
	}
}

export class BasesOkrTrackerModal extends Modal {
	private plugin: BasesOkrTrackerPlugin;
	private showVelocity = false;
	private statusFilter: 'all' | ConfidenceStatus = 'all';
	private keydownHandler: ((event: KeyboardEvent) => void) | null = null;

	constructor(app: App, plugin: BasesOkrTrackerPlugin) {
		super(app);
		this.plugin = plugin;
	}

	onOpen(): void {
		this.plugin.openModals.add(this);
		this.modalEl.addClass('bokr-modal');
		this.keydownHandler = (event: KeyboardEvent) => {
			if (event.metaKey || event.ctrlKey || event.altKey) return;
			const target = event.target as HTMLElement | null;
			if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
				return;
			}
			const shortcutMap: Record<string, 'all' | ConfidenceStatus> = {
				'1': 'all',
				'2': 'on-track',
				'3': 'at-risk',
				'4': 'off-track',
			};
			const nextFilter = shortcutMap[event.key];
			if (nextFilter && nextFilter !== this.statusFilter) {
				event.preventDefault();
				this.statusFilter = nextFilter;
				void this.render();
			}
		};
		this.modalEl.addEventListener('keydown', this.keydownHandler);
		void this.render();
	}

	onClose(): void {
		if (this.keydownHandler) {
			this.modalEl.removeEventListener('keydown', this.keydownHandler);
			this.keydownHandler = null;
		}
		this.plugin.openModals.delete(this);
		this.contentEl.empty();
	}

	private async render(): Promise<void> {
		const { contentEl } = this;
		contentEl.empty();
		contentEl.createEl('h3', { text: 'Bases OKR Tracker' });

		const controls = contentEl.createDiv({
			cls: 'bokr-controls',
			attr: { role: 'toolbar', 'aria-label': 'OKR tracker actions' },
		});
		const velBtn = controls.createEl('button', {
			text: this.showVelocity ? 'Hide velocity' : 'Quarterly velocity (Pro)',
			attr: {
				type: 'button',
				'aria-pressed': this.showVelocity ? 'true' : 'false',
			},
		});
		velBtn.addEventListener('click', () => {
			this.showVelocity = !this.showVelocity;
			if (this.showVelocity && !isPro()) {
				proNotice(VELOCITY_PRO_LEAD);
				this.showVelocity = false;
			}
			void this.render();
		});

		const copyBtn = controls.createEl('button', {
			text: 'Copy Markdown',
			attr: { type: 'button', 'aria-label': 'Copy OKR Markdown summary to clipboard' },
		});
		copyBtn.addEventListener('click', () => {
			void this.plugin.copyCurrentReportMarkdown();
		});

		const exportBtn = controls.createEl('button', {
			text: 'Export executive CSV (Pro)',
			attr: { type: 'button', 'aria-label': 'Export executive OKR Markdown and CSV to vault' },
		});
		exportBtn.addEventListener('click', () => {
			void this.plugin.exportExecutiveReportToVault();
		});

		const report = await this.plugin.evaluateCurrentVault();
		if (report.truncated && !isPro()) {
			proNotice(MULTI_QUARTER_PRO_LEAD);
		}

		const body = contentEl.createDiv();
		renderOkrTrackerReport(body, report, {
			statusFilter: this.statusFilter,
			onStatusFilterChange: (next) => {
				this.statusFilter = next;
				void this.render();
			},
			onBumpKr: (notePath) => {
				void this.plugin.bumpKeyResultProgress(notePath).then(() => this.render());
			},
		});
	}
}
