import type { WhatProFeature } from './license/github-obsidian';

export const PRO_FEATURES: WhatProFeature[] = [
	{
		id: 'multi-quarter-scale',
		line: 'Track up to 100 objectives across 12 quarters instead of the 5-objective and 1-quarter free cap.',
		gate: {
			file: 'src/modal.ts',
			text: 'if (report.truncated && !isPro()) { proNotice(MULTI_QUARTER_PRO_LEAD); }',
		},
	},
	{
		id: 'quarterly-velocity',
		line: 'Compare quarter-over-quarter completion velocity and team alignment gaps in one boardroom view.',
		gate: {
			file: 'src/modal.ts',
			text: 'if (this.showVelocity && !isPro()) { proNotice(VELOCITY_PRO_LEAD); }',
		},
	},
	{
		id: 'executive-okr-export',
		line: 'Write executive Markdown scorecards and RFC-4180 CSV OKR tables straight into your vault.',
		gate: {
			file: 'src/main.ts',
			text: 'if (!isPro()) { proNotice(EXECUTIVE_EXPORT_PRO_LEAD); return; }',
		},
	},
];
