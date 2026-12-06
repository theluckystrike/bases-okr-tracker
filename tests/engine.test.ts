import { describe, expect, it } from 'vitest';
import {
	buildOkrTrackerReport,
	classifyConfidenceStatus,
	computeConfidenceScore,
	computeKrProgress,
	extractQuarter,
	filterObjectivesByStatus,
	FREE_MAX_OBJECTIVES,
	parseBaseOkrConfig,
	parseInlineKeyResults,
	type OkrSourceNote,
} from '../src/engine';

describe('bases-okr-tracker engine', () => {
	it('extracts canonical quarter formats from common strings', () => {
		expect(extractQuarter('2026-Q4')).toBe('2026-Q4');
		expect(extractQuarter('Q2 2026')).toBe('2026-Q2');
		expect(extractQuarter('2026 q1')).toBe('2026-Q1');
		expect(extractQuarter('Q3/2027')).toBe('2027-Q3');
		expect(extractQuarter('none')).toBe('');
	});

	it('parses Bases YAML folder, tag, quarter filter, and columns', () => {
		const yaml = `
views:
  - type: table
    name: Q4 Leadership OKRs
    filters:
      and:
        - file.inFolder("Strategy/OKRs")
        - file.hasTag("#okr")
        - quarter == "2026-Q4"
    order:
      - file.name
      - team
      - owner
      - confidence
`;
		const cfg = parseBaseOkrConfig(yaml);
		expect(cfg.viewName).toBe('Q4 Leadership OKRs');
		expect(cfg.folder).toBe('Strategy/OKRs');
		expect(cfg.tag).toBe('okr');
		expect(cfg.quarter).toBe('2026-Q4');
		expect(cfg.columns).toEqual(['team', 'owner', 'confidence']);
	});

	it('computes increase-direction KR progress clamped between 0 and 100', () => {
		expect(computeKrProgress(0, 50, 100, 'increase')).toBe(50);
		expect(computeKrProgress(100, 175, 200, 'increase')).toBe(75);
		expect(computeKrProgress(0, 140, 100, 'increase')).toBe(100);
		expect(computeKrProgress(10, 5, 100, 'increase')).toBe(0);
	});

	it('computes decrease-direction KR progress for latency or churn targets', () => {
		expect(computeKrProgress(800, 500, 200, 'decrease')).toBe(50);
		expect(computeKrProgress(800, 200, 200, 'decrease')).toBe(100);
		expect(computeKrProgress(800, 900, 200, 'decrease')).toBe(0);
	});

	it('handles degenerate zero-span KR targets without NaN', () => {
		expect(computeKrProgress(100, 100, 100, 'increase')).toBe(100);
		expect(computeKrProgress(100, 90, 100, 'increase')).toBe(0);
		expect(computeKrProgress(50, 40, 50, 'decrease')).toBe(100);
	});

	it('classifies confidence bands accurately', () => {
		expect(classifyConfidenceStatus(0.85)).toBe('on-track');
		expect(classifyConfidenceStatus(0.7)).toBe('on-track');
		expect(classifyConfidenceStatus(0.55)).toBe('at-risk');
		expect(classifyConfidenceStatus(0.3)).toBe('off-track');
	});

	it('computes automatic confidence score relative to quarter elapsed pace', () => {
		const ahead = computeConfidenceScore(70, 50);
		expect(ahead.status).toBe('on-track');
		expect(ahead.score).toBeGreaterThanOrEqual(0.85);

		const behind = computeConfidenceScore(15, 70);
		expect(behind.status).toBe('off-track');
		expect(behind.score).toBeLessThan(0.45);
	});

	it('blends explicit check-in confidence with automatic pace score', () => {
		const autoOnly = computeConfidenceScore(40, 50);
		const blended = computeConfidenceScore(40, 50, 0.2);
		expect(blended.score).toBeLessThan(autoOnly.score);
	});

	it('parses inline checkbox key results inside an objective note body', () => {
		const body = [
			'- [ ] KR: Publish 20 tutorials (12/20 guides)',
			'- [x] KR: Launch self-serve billing (1/1 milestone)',
			'- [ ] Regular todo without metrics',
		].join('\n');
		const krs = parseInlineKeyResults(
			body,
			{ id: 'growth', path: 'OKRs/Growth.md', owner: 'Ana', team: 'Growth', quarter: '2026-Q4' },
			50,
		);
		expect(krs).toHaveLength(2);
		expect(krs[0].progressPercent).toBe(60);
		expect(krs[0].unit).toBe('guides');
		expect(krs[1].progressPercent).toBe(100);
	});

	it('rolls up weighted key-result notes under parent objectives', () => {
		const notes: OkrSourceNote[] = [
			{
				path: 'OKRs/Obj-Reliability.md',
				title: 'Obj-Reliability',
				folder: 'OKRs',
				tags: ['okr'],
				properties: { type: 'objective', quarter: '2026-Q4', team: 'Platform', owner: 'Maya' },
			},
			{
				path: 'OKRs/KR-Uptime.md',
				title: 'Uptime SLA',
				folder: 'OKRs',
				tags: ['okr'],
				properties: {
					type: 'key-result',
					objective: '[[Obj-Reliability]]',
					start: 0,
					current: 80,
					target: 100,
					weight: 3,
				},
			},
			{
				path: 'OKRs/KR-Latency.md',
				title: 'P99 Latency',
				folder: 'OKRs',
				tags: ['okr'],
				properties: {
					type: 'key-result',
					objective: 'Obj-Reliability',
					direction: 'decrease',
					start: 600,
					current: 400,
					target: 200,
					weight: 1,
				},
			},
		];
		const report = buildOkrTrackerReport({ notes, quarterElapsedPercent: 60 });
		expect(report.objectiveCount).toBe(1);
		expect(report.keyResultCount).toBe(2);
		// Weighted average: (80*3 + 50*1) / 4 = 72.5
		expect(report.objectives[0].progressPercent).toBe(72.5);
		expect(report.objectives[0].status).toBe('on-track');
	});

	it('creates synthetic objective bucket when KR references an uncreated objective', () => {
		const notes: OkrSourceNote[] = [
			{
				path: 'OKRs/KR-Orphan.md',
				title: 'Reduce Support Tickets',
				properties: {
					type: 'kr',
					objective: 'Customer Delight',
					quarter: '2026-Q4',
					team: 'Support',
					start: 200,
					current: 150,
					target: 100,
					direction: 'decrease',
				},
			},
		];
		const report = buildOkrTrackerReport({ notes, quarterElapsedPercent: 50 });
		expect(report.objectiveCount).toBe(1);
		expect(report.objectives[0].title).toBe('Customer Delight');
		expect(report.objectives[0].progressPercent).toBe(50);
	});

	it('filters notes by folder and tag from Bases YAML scope', () => {
		const notes: OkrSourceNote[] = [
			{
				path: 'OKRs/InScope.md',
				title: 'InScope',
				folder: 'OKRs',
				tags: ['okr'],
				properties: { type: 'objective', quarter: '2026-Q4', progress: 80 },
			},
			{
				path: 'Archive/OutScope.md',
				title: 'OutScope',
				folder: 'Archive',
				tags: ['okr'],
				properties: { type: 'objective', quarter: '2026-Q4', progress: 20 },
			},
		];
		const baseYaml = 'filters:\n  and:\n    - file.inFolder("OKRs")\n    - file.hasTag("okr")';
		const report = buildOkrTrackerReport({ notes, baseYaml, quarterElapsedPercent: 50 });
		expect(report.objectiveCount).toBe(1);
		expect(report.objectives[0].title).toBe('InScope');
	});

	it('computes team alignment rollups and alignment gap vs overall average', () => {
		const notes: OkrSourceNote[] = [
			{
				path: 'OKRs/O1.md',
				title: 'Core API',
				properties: { type: 'objective', quarter: '2026-Q4', team: 'Platform', progress: 90 },
			},
			{
				path: 'OKRs/O2.md',
				title: 'Funnel Conversion',
				properties: { type: 'objective', quarter: '2026-Q4', team: 'Growth', progress: 30 },
			},
		];
		const report = buildOkrTrackerReport({ notes, quarterElapsedPercent: 60 });
		expect(report.overallProgressPercent).toBe(60);
		expect(report.teamRollups).toHaveLength(2);
		expect(report.teamRollups[0].team).toBe('Platform');
		expect(report.teamRollups[0].alignmentGapPercent).toBe(30);
		expect(report.teamRollups[1].team).toBe('Growth');
		expect(report.teamRollups[1].alignmentGapPercent).toBe(-30);
	});

	it('enforces Free objective cap and marks truncated true', () => {
		const notes: OkrSourceNote[] = Array.from({ length: FREE_MAX_OBJECTIVES + 3 }, (_, i) => ({
			path: `OKRs/Obj-${i + 1}.md`,
			title: `Objective ${i + 1}`,
			properties: { type: 'objective', quarter: '2026-Q4', team: 'Product', progress: 60 },
		}));
		const report = buildOkrTrackerReport({ notes, quarterElapsedPercent: 50, isPro: false });
		expect(report.truncated).toBe(true);
		expect(report.objectiveCount).toBe(FREE_MAX_OBJECTIVES);
		expect(report.totalObjectivesScanned).toBe(FREE_MAX_OBJECTIVES + 3);
		expect(report.executiveMarkdown).toBe('');
		expect(report.csvContent).toBe('');
	});

	it('enforces Free single-quarter cap when multiple quarters exist', () => {
		const notes: OkrSourceNote[] = [
			{
				path: 'OKRs/Q3.md',
				title: 'Q3 Goal',
				properties: { type: 'objective', quarter: '2026-Q3', progress: 85 },
			},
			{
				path: 'OKRs/Q4.md',
				title: 'Q4 Goal',
				properties: { type: 'objective', quarter: '2026-Q4', progress: 55 },
			},
		];
		const report = buildOkrTrackerReport({ notes, quarterElapsedPercent: 50, isPro: false });
		expect(report.truncated).toBe(true);
		expect(report.objectiveCount).toBe(1);
		expect(report.activeQuarter).toBe('2026-Q4');
		expect(report.quarterTrends).toHaveLength(0);
	});

	it('unlocks multi-quarter velocity trends and executive exports for Pro users', () => {
		const notes: OkrSourceNote[] = [
			{
				path: 'OKRs/Q3.md',
				title: 'Q3 Goal',
				properties: { type: 'objective', quarter: '2026-Q3', team: 'Platform', owner: 'Maya', progress: 88 },
			},
			{
				path: 'OKRs/Q4.md',
				title: 'Q4 Goal',
				properties: { type: 'objective', quarter: '2026-Q4', team: 'Growth', owner: 'Liam', progress: 64 },
			},
		];
		const report = buildOkrTrackerReport({ notes, quarterElapsedPercent: 50, isPro: true });
		expect(report.truncated).toBe(false);
		expect(report.objectiveCount).toBe(2);
		expect(report.quarterTrends).toHaveLength(2);
		expect(report.executiveMarkdown).toContain('## Team alignment rollup');
		expect(report.executiveMarkdown).toContain('## Quarterly velocity trend');
		expect(report.csvContent).toContain('quarter,team,owner,objective,key_result');
	});

	it('escapes commas and quotes properly in RFC-4180 CSV export', () => {
		const notes: OkrSourceNote[] = [
			{
				path: 'OKRs/O1.md',
				title: 'Grow "Core", Enterprise ARR',
				properties: { type: 'objective', quarter: '2026-Q4', team: 'Sales', owner: 'Alex', progress: 72 },
			},
		];
		const report = buildOkrTrackerReport({ notes, quarterElapsedPercent: 50, isPro: true });
		expect(report.csvContent).toContain('"Grow ""Core"", Enterprise ARR"');
	});

	it('produces clean free Markdown summary even with zero matching objectives', () => {
		const report = buildOkrTrackerReport({ notes: [], quarterElapsedPercent: 40 });
		expect(report.objectiveCount).toBe(0);
		expect(report.overallProgressPercent).toBe(0);
		expect(report.overallConfidence).toBe(0);
		expect(report.markdownSummary).toContain('Objectives: 0');
	});

	it('respects explicit quarterFilter over auto-detected latest quarter', () => {
		const notes: OkrSourceNote[] = [
			{
				path: 'OKRs/Q2.md',
				title: 'Q2 Launch',
				properties: { type: 'objective', quarter: '2026-Q2', progress: 95 },
			},
			{
				path: 'OKRs/Q4.md',
				title: 'Q4 Scale',
				properties: { type: 'objective', quarter: '2026-Q4', progress: 40 },
			},
		];
		const report = buildOkrTrackerReport({ notes, quarterFilter: '2026-Q2', quarterElapsedPercent: 90 });
		expect(report.activeQuarter).toBe('2026-Q2');
		expect(report.objectiveCount).toBe(1);
		expect(report.objectives[0].title).toBe('Q2 Launch');
	});

	it('counts on-track, at-risk, and off-track objectives accurately across mixed teams', () => {
		const notes: OkrSourceNote[] = [
			{ path: 'OKRs/A.md', title: 'A', properties: { type: 'objective', quarter: '2026-Q4', progress: 85 } },
			{ path: 'OKRs/B.md', title: 'B', properties: { type: 'objective', quarter: '2026-Q4', progress: 45 } },
			{ path: 'OKRs/C.md', title: 'C', properties: { type: 'objective', quarter: '2026-Q4', progress: 10 } },
		];
		const report = buildOkrTrackerReport({ notes, quarterElapsedPercent: 75 });
		expect(report.onTrackCount).toBe(1);
		expect(report.atRiskCount).toBe(1);
		expect(report.offTrackCount).toBe(1);
		expect(filterObjectivesByStatus(report.objectives, 'all').length).toBe(3);
		expect(filterObjectivesByStatus(report.objectives, 'on-track').map((o) => o.title)).toEqual(['A']);
		expect(filterObjectivesByStatus(report.objectives, 'at-risk').map((o) => o.title)).toEqual(['B']);
		expect(filterObjectivesByStatus(report.objectives, 'off-track').map((o) => o.title)).toEqual(['C']);
	});

	it('parses comma-formatted inline key results and preserves fallback when numeric properties are empty strings', () => {
		const inline = parseInlineKeyResults(
			'- [ ] Grow monthly active users (2,500 / 5,000 users)\n- [x] Ship v2 (1,000 / 1,000 users)',
			{ id: 'obj-1', path: 'OKRs/O1.md', owner: 'Ada', team: 'Growth', quarter: '2026-Q4' },
			50,
		);
		expect(inline.length).toBe(2);
		expect(inline[0]?.currentValue).toBe(2500);
		expect(inline[0]?.targetValue).toBe(5000);
		expect(inline[0]?.progressPercent).toBe(50);
		expect(inline[1]?.progressPercent).toBe(100);

		const notes: OkrSourceNote[] = [
			{
				path: 'OKRs/O1.md',
				title: 'Expand Revenue',
				properties: { type: 'objective', quarter: '2026-Q4' },
			},
			{
				path: 'OKRs/KR1.md',
				title: 'ARR Target',
				properties: {
					type: 'key_result',
					objective: '[[Expand Revenue]]',
					quarter: '2026-Q4',
					start: '',
					current: '$1,500',
					target: '$3,000',
					weight: '',
				},
			},
		];
		const report = buildOkrTrackerReport({ notes, quarterElapsedPercent: 50 });
		expect(report.objectives[0]?.progressPercent).toBe(50);
		expect(report.objectives[0]?.keyResults[0]?.weight).toBe(1);
	});
});
