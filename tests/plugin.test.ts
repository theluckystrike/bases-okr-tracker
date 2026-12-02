import { describe, expect, it, vi } from 'vitest';
import { App, type PluginManifest } from 'obsidian';
import BasesOkrTrackerPlugin from '../src/main';
import { DEFAULT_SETTINGS, normalizeSettings } from '../src/settings';
import { MONTHLY_SPONSOR_URL, ONE_TIME_SPONSOR_URL, PRO_UI } from '../src/pro';
import { renderOkrTrackerReport } from '../src/modal';
import { buildOkrTrackerReport } from '../src/engine';

const MANIFEST: PluginManifest = {
	id: 'bases-okr-tracker',
	name: 'Bases OKR Tracker',
	version: '1.0.0',
	minAppVersion: '1.13.4',
	description: 'OKR tracker',
	author: 'Michael Lip',
	isDesktopOnly: false,
};

describe('bases-okr-tracker plugin lifecycle and settings', () => {
	it('normalizes settings within valid bounds', () => {
		const norm = normalizeSettings({ quarterElapsedPercent: 180, scopeFolder: ' OKRs ' });
		expect(norm.quarterElapsedPercent).toBe(100);
		expect(norm.scopeFolder).toBe('OKRs');
		expect(norm.exportFolder).toBe(DEFAULT_SETTINGS.exportFolder);
	});

	it('exposes the live native GitHub Sponsors tier URLs and pricing copy', () => {
		expect(ONE_TIME_SPONSOR_URL).toBe(
			'https://github.com/sponsors/theluckystrike/sponsorships?tier_id=690565',
		);
		expect(MONTHLY_SPONSOR_URL).toBe(
			'https://github.com/sponsors/theluckystrike/sponsorships?tier_id=690564',
		);
		expect(PRO_UI.priceText).toContain('$29 once (Tier 2, next $49, final $79) or $9 a month');
	});

	it('loads and unloads cleanly with commands and code block processor registered', async () => {
		const app = new App();
		const plugin = new BasesOkrTrackerPlugin(app, MANIFEST);
		const cmdSpy = vi.spyOn(plugin, 'addCommand');
		const cbSpy = vi.spyOn(plugin, 'registerMarkdownCodeBlockProcessor');
		await plugin.onload();
		expect(cmdSpy).toHaveBeenCalled();
		expect(cbSpy).toHaveBeenCalledWith('bases-okr-tracker', expect.any(Function));
		plugin.onunload();
		expect(plugin.pro).toBeNull();
	});

	it('renders KPI cards, objective cards, and team rollups into the DOM', () => {
		const report = buildOkrTrackerReport({
			notes: [
				{
					path: 'OKRs/O1.md',
					title: 'Ship Q4 Platform',
					properties: { type: 'objective', quarter: '2026-Q4', team: 'Platform', owner: 'Maya' },
					body: '- [ ] KR: Reach 99.9% uptime (90/100 %)',
				},
			],
			quarterElapsedPercent: 60,
		});
		const host = document.createElement('div');
		renderOkrTrackerReport(host, report);
		expect(host.querySelectorAll('.bokr-kpi-card').length).toBe(4);
		expect(host.querySelectorAll('.bokr-objective-card').length).toBe(1);
		expect(host.querySelectorAll('.bokr-team-row').length).toBe(1);
	});
});
