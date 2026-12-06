import { describe, expect, it, vi } from 'vitest';
import { App, type PluginManifest } from 'obsidian';
import BasesOkrTrackerPlugin from '../src/main';
import { DEFAULT_SETTINGS, normalizeSettings } from '../src/settings';
import { MONTHLY_SPONSOR_URL, ONE_TIME_SPONSOR_URL, PRO_UI } from '../src/pro';
import {
	PRO_MONTHLY_CHECKOUT_URL,
	PRO_SPONSOR_CHECKOUT_URL,
	PRO_VALUE_HEADLINE,
} from '../src/license/pro-value-card';
import { TIER2_CUTOFF_MS } from '../src/license/github';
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
			'https://github.com/sponsors/theluckystrike/sponsorships?tier_id=690565&frequency=one-time',
		);
		expect(MONTHLY_SPONSOR_URL).toBe(
			'https://github.com/sponsors/theluckystrike/sponsorships?tier_id=690564&frequency=recurring',
		);
		expect(PRO_SPONSOR_CHECKOUT_URL).toBe(ONE_TIME_SPONSOR_URL);
		expect(PRO_MONTHLY_CHECKOUT_URL).toBe(MONTHLY_SPONSOR_URL);
		expect(PRO_VALUE_HEADLINE).toContain('278+ NoteMods');
		expect(TIER2_CUTOFF_MS).toBe(Date.parse('2026-12-04T00:00:00Z'));
		expect(PRO_UI.priceText).toContain('$29 once (Tier 2, next $49, final $79) or $9/mo (cancel anytime)');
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
		renderOkrTrackerReport(host, report, {
			statusFilter: 'all',
			onStatusFilterChange: () => {},
		});
		expect(host.querySelectorAll('.bokr-kpi-card').length).toBe(4);
		expect(host.querySelectorAll('.bokr-objective-card').length).toBe(1);
		expect(host.querySelectorAll('.bokr-team-row').length).toBe(1);
		expect(host.querySelector('[role="region"]')?.getAttribute('aria-label')).toContain('2026-Q4');
		expect(host.querySelector('[role="status"]')?.getAttribute('aria-live')).toBe('polite');
		expect(host.querySelector('[role="progressbar"]')?.getAttribute('aria-valuenow')).toBe('90');
		expect(host.querySelector('[role="group"][aria-label="Filter objectives by confidence status"]')).not.toBeNull();
	});

	it('survives unreadable markdown files during collectOkrNotes', async () => {
		const app = new App();
		const plugin = new BasesOkrTrackerPlugin(app, MANIFEST);
		const fakeFile = { path: 'OKRs/broken.md', basename: 'broken' } as never;
		vi.spyOn(app.vault, 'getMarkdownFiles').mockReturnValue([fakeFile]);
		vi.spyOn(app.vault, 'cachedRead').mockRejectedValue(new Error('ENOENT'));
		const notes = await plugin.collectOkrNotes();
		expect(notes).toHaveLength(1);
		expect(notes[0]?.body).toBe('');
	});
});
