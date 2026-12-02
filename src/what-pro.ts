import type { App } from 'obsidian';
import type { SponsorsManager } from './license/index';
import {
	showWhatProAdds,
	type WhatProDemoFeature,
	type WhatProModal,
} from './license/github-obsidian';
import { buildOkrTrackerReport, type OkrSourceNote } from './engine';
import { PRO_UI, SPONSORS } from './pro';
import { PRO_FEATURES } from './pro-features';

const SAMPLE_NOTES: OkrSourceNote[] = [
	{
		path: 'OKRs/Q3-Platform-Reliability.md',
		title: 'Platform Reliability',
		folder: 'OKRs',
		tags: ['okr'],
		properties: { type: 'objective', quarter: '2026-Q3', team: 'Platform', owner: 'Maya' },
		body: '- [ ] KR: Cut p99 latency under 200ms (82/100 %)\n- [x] KR: Ship zero-downtime deploys (10/10 releases)',
	},
	{
		path: 'OKRs/Q4-Self-Serve-Growth.md',
		title: 'Self-Serve Growth',
		folder: 'OKRs',
		tags: ['okr'],
		properties: { type: 'objective', quarter: '2026-Q4', team: 'Growth', owner: 'Liam' },
		body: '- [ ] KR: Reach 400 active teams (310/400 teams)\n- [ ] KR: Lift trial activation to 45% (38/45 %)',
	},
];

function demoText(el: HTMLElement, label: string, body: string): void {
	el.createEl('p', { text: label, cls: 'setting-item-description' });
	el.createEl('pre', { text: body });
}

const DEMOS: Record<string, WhatProDemoFeature['demo']> = {
	'multi-quarter-scale': (el) => {
		demoText(
			el,
			'Track up to 100 objectives across 12 quarters without losing historical scorecards.',
			'Free cap: 5 objectives / 1 quarter | Pro cap: 100 objectives / 12 quarters',
		);
	},
	'quarterly-velocity': (el) => {
		const report = buildOkrTrackerReport({
			notes: SAMPLE_NOTES,
			quarterElapsedPercent: 60,
			isPro: true,
		});
		const lines = report.quarterTrends.map(
			(q) => `${q.quarter}: ${q.averageProgressPercent}% progress | conf ${q.averageConfidence.toFixed(2)}`,
		);
		demoText(el, 'Multi-quarter OKR velocity comparison.', lines.join('\n'));
	},
	'executive-okr-export': (el) => {
		const report = buildOkrTrackerReport({
			notes: SAMPLE_NOTES,
			quarterElapsedPercent: 60,
			isPro: true,
		});
		demoText(el, 'RFC-4180 CSV export ready for executive reporting.', report.csvContent);
	},
};

export function whatProFeatures(): WhatProDemoFeature[] {
	return PRO_FEATURES.map((f) => ({
		...f,
		demo: DEMOS[f.id] ?? ((el: HTMLElement) => void el.createEl('p', { text: f.line })),
	}));
}

export function openWhatPro(
	app: App,
	pro: SponsorsManager | null,
	pluginId: string,
	pluginName: string,
): WhatProModal {
	return showWhatProAdds(
		app,
		pro,
		{
			pluginId,
			pluginName,
			features: whatProFeatures(),
			priceText: PRO_UI.priceText,
		},
		SPONSORS,
	);
}
