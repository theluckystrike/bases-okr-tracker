import { PluginSettingTab, type App, type Setting, type SettingDefinitionItem } from 'obsidian';
import { helloSettingItems } from './hello/settings';
import {
	proNoticeKind,
	renderProValueCard,
	sponsorsSettingItemsWithWhatPro,
} from './license/github-obsidian';
import type BasesOkrTrackerPlugin from './main';
import { PLUGIN_ID, PRO_UI } from './pro';

export interface BasesOkrTrackerSettings {
	scopeFolder: string;
	scopeTag: string;
	activeQuarter: string;
	quarterElapsedPercent: number;
	exportFolder: string;
}

export const DEFAULT_SETTINGS: BasesOkrTrackerSettings = {
	scopeFolder: '',
	scopeTag: '',
	activeQuarter: '',
	quarterElapsedPercent: 50,
	exportFolder: 'OKR-Reports',
};

export function normalizeSettings(
	raw: Partial<BasesOkrTrackerSettings> | null | undefined,
): BasesOkrTrackerSettings {
	const rawElapsed = Number(raw?.quarterElapsedPercent);
	const quarterElapsedPercent = Number.isFinite(rawElapsed)
		? Math.max(1, Math.min(100, Math.round(rawElapsed)))
		: DEFAULT_SETTINGS.quarterElapsedPercent;

	const pick = (v: unknown, fallback: string): string =>
		typeof v === 'string' && v.trim() ? v.trim() : fallback;

	return {
		scopeFolder: typeof raw?.scopeFolder === 'string' ? raw.scopeFolder.trim() : '',
		scopeTag: typeof raw?.scopeTag === 'string' ? raw.scopeTag.trim() : '',
		activeQuarter: typeof raw?.activeQuarter === 'string' ? raw.activeQuarter.trim() : '',
		quarterElapsedPercent,
		exportFolder: pick(raw?.exportFolder, DEFAULT_SETTINGS.exportFolder),
	};
}

export class BasesOkrTrackerSettingTab extends PluginSettingTab {
	private plugin: BasesOkrTrackerPlugin;

	constructor(app: App, plugin: BasesOkrTrackerPlugin) {
		super(app, plugin);
		this.plugin = plugin;
	}

	getSettingDefinitions(): SettingDefinitionItem[] {
		return [
			...(this.plugin.hello ? helloSettingItems(this.plugin.hello) : []),
			{
				name: 'OKR tracking defaults',
				items: [
					{
						name: 'Scope folder',
						desc: 'Optional folder prefix limiting scanned objective and key-result notes.',
						control: { type: 'text', key: 'scopeFolder', placeholder: 'OKRs' },
					},
					{
						name: 'Scope tag',
						desc: 'Optional tag filter without the leading hash.',
						control: { type: 'text', key: 'scopeTag', placeholder: 'okr' },
					},
					{
						name: 'Active quarter',
						desc: 'Optional quarter filter such as 2026-Q4. Leave blank to auto-detect.',
						control: { type: 'text', key: 'activeQuarter', placeholder: '2026-Q4' },
					},
					{
						name: 'Quarter elapsed percent',
						desc: 'Percentage of the quarter elapsed (1 to 100) used for automatic confidence scoring.',
						control: { type: 'text', key: 'quarterElapsedPercent', placeholder: '50' },
					},
					{
						name: 'Export folder',
						desc: 'Vault folder where Pro writes executive Markdown scorecards and CSV tables.',
						control: { type: 'text', key: 'exportFolder', placeholder: 'OKR-Reports' },
					},
				],
			},
			{
				name: 'Pro catalog value',
				visible: () => !this.plugin.pro || proNoticeKind(this.plugin.pro) === 'pitch',
				render: (setting: Setting) => {
					setting.settingEl.empty();
					renderProValueCard(setting.settingEl, {
						pluginId: PLUGIN_ID,
						surface: 'settings',
						detail: PRO_UI.proSummary,
					});
				},
			},
			...(this.plugin.pro
				? sponsorsSettingItemsWithWhatPro(this.plugin.pro, PRO_UI, () => this.plugin.openWhatPro())
				: []),
		];
	}

	getControlValue(key: string): unknown {
		const val = (this.plugin.settings as unknown as Record<string, unknown>)[key];
		if (key === 'quarterElapsedPercent') {
			return typeof val === 'number' ? String(val) : '';
		}
		return val;
	}

	async setControlValue(key: string, value: unknown): Promise<void> {
		const next: Record<string, unknown> = { ...this.plugin.settings, [key]: value };
		this.plugin.settings = normalizeSettings(next);
		await this.plugin.saveSettings();
	}
}
