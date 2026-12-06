export const FREE_MAX_OBJECTIVES = 5;
export const PRO_MAX_OBJECTIVES = 100;
export const FREE_MAX_QUARTERS = 1;
export const PRO_MAX_QUARTERS = 12;

export type KrDirection = 'increase' | 'decrease';
export type ConfidenceStatus = 'on-track' | 'at-risk' | 'off-track';

export interface OkrSourceNote {
	path: string;
	title: string;
	folder?: string;
	tags?: string[];
	properties: Record<string, unknown>;
	body?: string;
}

export interface ParsedBaseOkrConfig {
	viewName: string;
	folder?: string;
	tag?: string;
	quarter?: string;
	columns: string[];
}

export interface KeyResultEntry {
	id: string;
	title: string;
	path: string;
	objectiveKey: string;
	owner: string;
	team: string;
	quarter: string;
	startValue: number;
	currentValue: number;
	targetValue: number;
	unit: string;
	direction: KrDirection;
	weight: number;
	progressPercent: number;
	confidenceScore: number;
	status: ConfidenceStatus;
	sourceType: 'note' | 'inline';
}

export interface ObjectiveRollup {
	id: string;
	title: string;
	path: string;
	owner: string;
	team: string;
	quarter: string;
	progressPercent: number;
	confidenceScore: number;
	status: ConfidenceStatus;
	keyResults: KeyResultEntry[];
}

export interface TeamAlignmentRollup {
	team: string;
	objectiveCount: number;
	keyResultCount: number;
	averageProgressPercent: number;
	averageConfidence: number;
	onTrackCount: number;
	atRiskCount: number;
	offTrackCount: number;
	alignmentGapPercent: number;
}

export interface QuarterVelocityPoint {
	quarter: string;
	objectiveCount: number;
	keyResultCount: number;
	averageProgressPercent: number;
	averageConfidence: number;
}

export interface OkrTrackerInput {
	notes: OkrSourceNote[];
	baseYaml?: string;
	scopeFolder?: string;
	scopeTag?: string;
	quarterFilter?: string;
	quarterElapsedPercent?: number;
	isPro?: boolean;
}

export interface OkrTrackerReport {
	viewName: string;
	activeQuarter: string;
	availableQuarters: string[];
	quarterElapsedPercent: number;
	isPro: boolean;
	truncated: boolean;
	truncatedReason: string;
	totalObjectivesScanned: number;
	objectiveCount: number;
	keyResultCount: number;
	overallProgressPercent: number;
	overallConfidence: number;
	onTrackCount: number;
	atRiskCount: number;
	offTrackCount: number;
	objectives: ObjectiveRollup[];
	teamRollups: TeamAlignmentRollup[];
	quarterTrends: QuarterVelocityPoint[];
	markdownSummary: string;
	executiveMarkdown: string;
	csvContent: string;
}

function round1(n: number): number {
	return Math.round(n * 10) / 10;
}

function round2(n: number): number {
	return Math.round(n * 100) / 100;
}

function clamp(n: number, min: number, max: number): number {
	return Math.max(min, Math.min(max, n));
}

function toNumber(v: unknown, fallback: number): number {
	if (typeof v === 'number' && Number.isFinite(v)) return v;
	if (typeof v === 'string') {
		const cleaned = v.replace(/[%,$,\s]/g, '').trim();
		if (!cleaned) return fallback;
		const parsed = Number(cleaned);
		if (Number.isFinite(parsed)) return parsed;
	}
	return fallback;
}

function toStr(v: unknown, fallback = ''): string {
	if (typeof v === 'string') {
		const t = v.trim();
		return t || fallback;
	}
	if (typeof v === 'number' && Number.isFinite(v)) return String(v);
	return fallback;
}

export function extractQuarter(raw: unknown): string {
	const s = toStr(raw).toUpperCase();
	if (!s) return '';
	const m1 = s.match(/(20\d{2})[-\s/]?Q([1-4])/);
	if (m1) return `${m1[1]}-Q${m1[2]}`;
	const m2 = s.match(/Q([1-4])[-\s/]?(20\d{2})/);
	if (m2) return `${m2[2]}-Q${m2[1]}`;
	return '';
}

export function parseBaseOkrConfig(yamlText: string): ParsedBaseOkrConfig {
	const result: ParsedBaseOkrConfig = {
		viewName: 'Quarterly OKR Tracker',
		columns: [],
	};
	if (!yamlText || !yamlText.trim()) return result;

	const nameMatch = yamlText.match(/^\s*-?\s*name\s*:\s*["']?([^"'\n]+)["']?/m);
	if (nameMatch?.[1]) result.viewName = nameMatch[1].trim();

	const folderMatch = yamlText.match(/file\.inFolder\(\s*["']([^"']+)["']\s*\)/);
	if (folderMatch?.[1]) result.folder = folderMatch[1].trim().replace(/^\/+|\/+$/g, '');

	const tagMatch = yamlText.match(/file\.hasTag\(\s*["']#?([^"']+)["']\s*\)/);
	if (tagMatch?.[1]) result.tag = tagMatch[1].trim().replace(/^#/, '');

	const quarterMatch = yamlText.match(/quarter\s*==\s*["']([^"']+)["']/);
	if (quarterMatch?.[1]) {
		const q = extractQuarter(quarterMatch[1]);
		if (q) result.quarter = q;
	}

	const orderBlock = yamlText.match(/order\s*:\s*\n((?:\s+-\s+[^\n]+\n?)+)/);
	if (orderBlock?.[1]) {
		for (const line of orderBlock[1].split('\n')) {
			const item = line.replace(/^\s*-\s*/, '').trim().replace(/^["']|["']$/g, '');
			if (item && !item.startsWith('file.')) {
				result.columns.push(item);
			}
		}
	}

	return result;
}

export function computeKrProgress(
	startValue: number,
	currentValue: number,
	targetValue: number,
	direction: KrDirection = 'increase',
): number {
	if (direction === 'decrease') {
		const span = startValue - targetValue;
		if (span <= 0) return currentValue <= targetValue ? 100 : 0;
		const pct = ((startValue - currentValue) / span) * 100;
		return round1(clamp(pct, 0, 100));
	}
	const span = targetValue - startValue;
	if (span <= 0) return currentValue >= targetValue ? 100 : 0;
	const pct = ((currentValue - startValue) / span) * 100;
	return round1(clamp(pct, 0, 100));
}

export function classifyConfidenceStatus(confidenceScore: number): ConfidenceStatus {
	if (confidenceScore >= 0.7) return 'on-track';
	if (confidenceScore >= 0.45) return 'at-risk';
	return 'off-track';
}

export function filterObjectivesByStatus(
	objectives: readonly ObjectiveRollup[],
	status: 'all' | ConfidenceStatus,
): ObjectiveRollup[] {
	if (status === 'all') return [...objectives];
	return objectives.filter((o) => o.status === status);
}

export function computeConfidenceScore(
	progressPercent: number,
	quarterElapsedPercent: number,
	explicitConfidence?: number,
): { score: number; status: ConfidenceStatus } {
	const elapsed = clamp(quarterElapsedPercent, 1, 100);
	const paceRatio = progressPercent / elapsed;
	let autoScore: number;
	if (progressPercent >= 100) {
		autoScore = 1.0;
	} else if (paceRatio >= 1.05) {
		autoScore = clamp(0.85 + (paceRatio - 1.05) * 0.2, 0.85, 0.98);
	} else if (paceRatio >= 0.8) {
		autoScore = 0.7 + ((paceRatio - 0.8) / 0.25) * 0.15;
	} else if (paceRatio >= 0.5) {
		autoScore = 0.45 + ((paceRatio - 0.5) / 0.3) * 0.25;
	} else {
		autoScore = clamp(0.15 + (paceRatio / 0.5) * 0.3, 0.1, 0.44);
	}

	const blended =
		typeof explicitConfidence === 'number' && Number.isFinite(explicitConfidence)
			? autoScore * 0.6 + clamp(explicitConfidence, 0, 1) * 0.4
			: autoScore;

	const score = round2(clamp(blended, 0, 1));
	return { score, status: classifyConfidenceStatus(score) };
}

export function parseInlineKeyResults(
	body: string,
	objective: { id: string; path: string; owner: string; team: string; quarter: string },
	quarterElapsedPercent: number,
): KeyResultEntry[] {
	if (!body) return [];
	const entries: KeyResultEntry[] = [];
	const lines = body.split(/\r?\n/);
	let idx = 0;

	for (const line of lines) {
		const m = line.match(
			/^\s*-\s*\[([ xX])\]\s*(?:KR\s*:\s*)?(.+?)\s*\(\s*(-?\d[\d,]*(?:\.\d+)?)\s*\/\s*(-?\d[\d,]*(?:\.\d+)?)\s*([^)]*)\)\s*$/,
		);
		if (!m) continue;
		idx += 1;
		const checked = (m[1] ?? '').toLowerCase() === 'x';
		const title = (m[2] ?? '').trim();
		const currentVal = Number((m[3] ?? '').replace(/,/g, ''));
		const targetVal = Number((m[4] ?? '').replace(/,/g, ''));
		if (!Number.isFinite(currentVal) || !Number.isFinite(targetVal)) continue;
		const unit = (m[5] ?? '').trim();
		const progress = checked ? 100 : computeKrProgress(0, currentVal, targetVal, 'increase');
		const conf = computeConfidenceScore(progress, quarterElapsedPercent);
		entries.push({
			id: `${objective.id}::inline-${idx}`,
			title,
			path: objective.path,
			objectiveKey: objective.id,
			owner: objective.owner,
			team: objective.team,
			quarter: objective.quarter,
			startValue: 0,
			currentValue: checked ? targetVal : currentVal,
			targetValue: targetVal,
			unit,
			direction: 'increase',
			weight: 1,
			progressPercent: progress,
			confidenceScore: conf.score,
			status: conf.status,
			sourceType: 'inline',
		});
	}
	return entries;
}

function escapeCsvCell(value: string | number): string {
	const s = String(value);
	if (s.includes(',') || s.includes('"') || s.includes('\n') || s.includes('\r')) {
		return `"${s.replace(/"/g, '""')}"`;
	}
	return s;
}

function normalizeLinkKey(raw: unknown): string {
	const s = toStr(raw);
	if (!s) return '';
	return (s.replace(/^\[\[|\]\]$/g, '').split('|')[0] ?? '').trim().toLowerCase();
}

function noteMatchesScope(note: OkrSourceNote, folder?: string, tag?: string): boolean {
	if (folder) {
		const normFolder = folder.replace(/^\/+|\/+$/g, '').toLowerCase();
		const noteFolder = (
			note.folder ?? (note.path.includes('/') ? note.path.slice(0, note.path.lastIndexOf('/')) : '')
		)
			.replace(/^\/+|\/+$/g, '')
			.toLowerCase();
		if (noteFolder !== normFolder && !noteFolder.startsWith(`${normFolder}/`)) {
			return false;
		}
	}
	if (tag) {
		const targetTag = tag.replace(/^#/, '').toLowerCase();
		const tags = (note.tags ?? []).map((t) => t.replace(/^#/, '').toLowerCase());
		const fmTags = Array.isArray(note.properties.tags)
			? note.properties.tags.map((t) => String(t).replace(/^#/, '').toLowerCase())
			: typeof note.properties.tags === 'string'
				? [note.properties.tags.replace(/^#/, '').toLowerCase()]
				: [];
		if (![...tags, ...fmTags].some((t) => t === targetTag || t.startsWith(`${targetTag}/`))) {
			return false;
		}
	}
	return true;
}

export function buildOkrTrackerReport(input: OkrTrackerInput): OkrTrackerReport {
	const parsedBase = parseBaseOkrConfig(input.baseYaml ?? '');
	const folder = input.scopeFolder?.trim() || parsedBase.folder;
	const tag = input.scopeTag?.trim() || parsedBase.tag;
	const isPro = Boolean(input.isPro);
	const quarterElapsedPercent = round1(clamp(input.quarterElapsedPercent ?? 50, 1, 100));

	const scopedNotes = input.notes.filter((n) => noteMatchesScope(n, folder, tag));

	const objectiveMap = new Map<
		string,
		{
			id: string;
			title: string;
			path: string;
			owner: string;
			team: string;
			quarter: string;
			explicitProgress?: number;
			explicitConfidence?: number;
			keyResults: KeyResultEntry[];
		}
	>();

	const krNotes: OkrSourceNote[] = [];

	for (const note of scopedNotes) {
		const props = note.properties ?? {};
		const typeRaw = toStr(props.type || props.okr_type).toLowerCase();
		const isKr =
			typeRaw === 'key-result' ||
			typeRaw === 'kr' ||
			typeRaw === 'key_result' ||
			(props.objective !== undefined && (props.target !== undefined || props.current !== undefined));
		const isObjective =
			!isKr &&
			(typeRaw === 'objective' ||
				typeRaw === 'okr' ||
				props.okr_quarter !== undefined ||
				props.quarter !== undefined);

		if (isKr) {
			krNotes.push(note);
			continue;
		}
		if (!isObjective) continue;

		const id = normalizeLinkKey(props.id || note.title);
		const quarter = extractQuarter(props.quarter || props.okr_quarter) || 'Unscheduled';
		const owner = toStr(props.owner, 'Unassigned');
		const team = toStr(props.team || props.department, 'General');
		const explicitConfidence =
			props.confidence !== undefined ? toNumber(props.confidence, NaN) : undefined;
		const explicitProgress =
			props.progress !== undefined ? toNumber(props.progress, NaN) : undefined;

		const obj = {
			id,
			title: toStr(props.title, note.title),
			path: note.path,
			owner,
			team,
			quarter,
			explicitProgress:
				explicitProgress !== undefined && Number.isFinite(explicitProgress)
					? clamp(explicitProgress, 0, 100)
					: undefined,
			explicitConfidence:
				explicitConfidence !== undefined && Number.isFinite(explicitConfidence)
					? clamp(explicitConfidence, 0, 1)
					: undefined,
			keyResults: [] as KeyResultEntry[],
		};

		if (note.body) {
			const inlineKrs = parseInlineKeyResults(
				note.body,
				{ id, path: note.path, owner, team, quarter },
				quarterElapsedPercent,
			);
			obj.keyResults.push(...inlineKrs);
		}
		objectiveMap.set(id, obj);
	}

	for (const note of krNotes) {
		const props = note.properties ?? {};
		const objKey = normalizeLinkKey(props.objective || props.parent_objective || 'unassigned-objective');
		const quarter = extractQuarter(props.quarter || props.okr_quarter) || objectiveMap.get(objKey)?.quarter || 'Unscheduled';
		const owner = toStr(props.owner, objectiveMap.get(objKey)?.owner ?? 'Unassigned');
		const team = toStr(props.team || props.department, objectiveMap.get(objKey)?.team ?? 'General');

		if (!objectiveMap.has(objKey)) {
			objectiveMap.set(objKey, {
				id: objKey,
				title: toStr(props.objective, 'Unlinked Objective').replace(/^\[\[|\]\]$/g, ''),
				path: note.path,
				owner,
				team,
				quarter,
				keyResults: [],
			});
		}

		const direction: KrDirection =
			toStr(props.direction).toLowerCase() === 'decrease' ? 'decrease' : 'increase';
		const startValue = toNumber(props.start ?? props.start_value, 0);
		const targetValue = toNumber(props.target ?? props.target_value, 100);
		const currentValue = toNumber(props.current ?? props.current_value, startValue);
		const weight = Math.max(0.1, toNumber(props.weight, 1));
		const unit = toStr(props.unit, '');
		const explicitConfRaw =
			props.confidence !== undefined ? toNumber(props.confidence, NaN) : undefined;
		const explicitConf =
			explicitConfRaw !== undefined && Number.isFinite(explicitConfRaw)
				? explicitConfRaw
				: undefined;

		const progressPercent = computeKrProgress(startValue, currentValue, targetValue, direction);
		const conf = computeConfidenceScore(progressPercent, quarterElapsedPercent, explicitConf);

		objectiveMap.get(objKey)?.keyResults.push({
			id: normalizeLinkKey(props.id || note.title),
			title: toStr(props.title, note.title),
			path: note.path,
			objectiveKey: objKey,
			owner,
			team,
			quarter,
			startValue,
			currentValue,
			targetValue,
			unit,
			direction,
			weight,
			progressPercent,
			confidenceScore: conf.score,
			status: conf.status,
			sourceType: 'note',
		});
	}

	const allObjectives: ObjectiveRollup[] = [...objectiveMap.values()]
		.map((obj) => {
			let progressPercent: number;
			let confidenceScore: number;

			if (obj.keyResults.length > 0) {
				const totalWeight = obj.keyResults.reduce((s, kr) => s + kr.weight, 0);
				progressPercent = round1(
					obj.keyResults.reduce((s, kr) => s + kr.progressPercent * kr.weight, 0) / totalWeight,
				);
				confidenceScore = round2(
					obj.keyResults.reduce((s, kr) => s + kr.confidenceScore * kr.weight, 0) / totalWeight,
				);
			} else {
				progressPercent = round1(obj.explicitProgress ?? 0);
				const computed = computeConfidenceScore(
					progressPercent,
					quarterElapsedPercent,
					obj.explicitConfidence,
				);
				confidenceScore = computed.score;
			}

			return {
				id: obj.id,
				title: obj.title,
				path: obj.path,
				owner: obj.owner,
				team: obj.team,
				quarter: obj.quarter,
				progressPercent,
				confidenceScore,
				status: classifyConfidenceStatus(confidenceScore),
				keyResults: obj.keyResults.sort((a, b) => a.title.localeCompare(b.title)),
			};
		})
		.sort((a, b) => a.quarter.localeCompare(b.quarter) || a.title.localeCompare(b.title));

	const availableQuarters = [...new Set(allObjectives.map((o) => o.quarter))].sort();
	const requestedQuarter = extractQuarter(input.quarterFilter || parsedBase.quarter);

	let truncated = false;
	const reasons: string[] = [];

	let filteredObjectives = requestedQuarter
		? allObjectives.filter((o) => o.quarter === requestedQuarter)
		: allObjectives;

	const maxQuarters = isPro ? PRO_MAX_QUARTERS : FREE_MAX_QUARTERS;
	const activeQuarters = [...new Set(filteredObjectives.map((o) => o.quarter))].sort();
	let activeQuarter = requestedQuarter || (activeQuarters[activeQuarters.length - 1] ?? 'All');

	if (!requestedQuarter && activeQuarters.length > maxQuarters) {
		truncated = true;
		reasons.push(`limited to ${maxQuarters} active quarter (${activeQuarters.length} found)`);
		const keptQuarters = new Set(activeQuarters.slice(-maxQuarters));
		filteredObjectives = filteredObjectives.filter((o) => keptQuarters.has(o.quarter));
		activeQuarter = [...keptQuarters].join(', ');
	} else if (!requestedQuarter && activeQuarters.length > 1) {
		activeQuarter = `${activeQuarters[0]} to ${activeQuarters[activeQuarters.length - 1]}`;
	}

	const totalObjectivesScanned = allObjectives.length;
	const maxObjectives = isPro ? PRO_MAX_OBJECTIVES : FREE_MAX_OBJECTIVES;
	if (filteredObjectives.length > maxObjectives) {
		truncated = true;
		reasons.push(`limited to ${maxObjectives} objectives (${filteredObjectives.length} found)`);
		filteredObjectives = filteredObjectives.slice(0, maxObjectives);
	}

	const objectiveCount = filteredObjectives.length;
	const keyResultCount = filteredObjectives.reduce((s, o) => s + o.keyResults.length, 0);
	const overallProgressPercent =
		objectiveCount > 0
			? round1(filteredObjectives.reduce((s, o) => s + o.progressPercent, 0) / objectiveCount)
			: 0;
	const overallConfidence =
		objectiveCount > 0
			? round2(filteredObjectives.reduce((s, o) => s + o.confidenceScore, 0) / objectiveCount)
			: 0;

	const onTrackCount = filteredObjectives.filter((o) => o.status === 'on-track').length;
	const atRiskCount = filteredObjectives.filter((o) => o.status === 'at-risk').length;
	const offTrackCount = filteredObjectives.filter((o) => o.status === 'off-track').length;

	// Team alignment rollups
	const teamMap = new Map<string, ObjectiveRollup[]>();
	for (const obj of filteredObjectives) {
		const list = teamMap.get(obj.team) ?? [];
		list.push(obj);
		teamMap.set(obj.team, list);
	}

	const teamRollups: TeamAlignmentRollup[] = [...teamMap.entries()]
		.map(([team, objs]) => {
			const avgProg = round1(objs.reduce((s, o) => s + o.progressPercent, 0) / objs.length);
			const avgConf = round2(objs.reduce((s, o) => s + o.confidenceScore, 0) / objs.length);
			return {
				team,
				objectiveCount: objs.length,
				keyResultCount: objs.reduce((s, o) => s + o.keyResults.length, 0),
				averageProgressPercent: avgProg,
				averageConfidence: avgConf,
				onTrackCount: objs.filter((o) => o.status === 'on-track').length,
				atRiskCount: objs.filter((o) => o.status === 'at-risk').length,
				offTrackCount: objs.filter((o) => o.status === 'off-track').length,
				alignmentGapPercent: round1(avgProg - overallProgressPercent),
			};
		})
		.sort((a, b) => b.averageProgressPercent - a.averageProgressPercent || a.team.localeCompare(b.team));

	// Multi-quarter velocity trend (Pro)
	const quarterTrends: QuarterVelocityPoint[] = [];
	if (isPro) {
		const qMap = new Map<string, ObjectiveRollup[]>();
		for (const obj of filteredObjectives) {
			const list = qMap.get(obj.quarter) ?? [];
			list.push(obj);
			qMap.set(obj.quarter, list);
		}
		for (const [quarter, objs] of [...qMap.entries()].sort(([a], [b]) => a.localeCompare(b))) {
			quarterTrends.push({
				quarter,
				objectiveCount: objs.length,
				keyResultCount: objs.reduce((s, o) => s + o.keyResults.length, 0),
				averageProgressPercent: round1(objs.reduce((s, o) => s + o.progressPercent, 0) / objs.length),
				averageConfidence: round2(objs.reduce((s, o) => s + o.confidenceScore, 0) / objs.length),
			});
		}
	}

	// Free Markdown summary
	const summaryLines: string[] = [
		`# ${parsedBase.viewName} (${activeQuarter})`,
		'',
		`- Objectives: ${objectiveCount} (${onTrackCount} on track, ${atRiskCount} at risk, ${offTrackCount} off track)`,
		`- Key results: ${keyResultCount}`,
		`- Overall progress: ${overallProgressPercent}% (quarter elapsed ${quarterElapsedPercent}%)`,
		`- Overall confidence: ${overallConfidence.toFixed(2)}`,
		'',
		'## Objectives',
	];
	for (const obj of filteredObjectives) {
		summaryLines.push(
			`- ${obj.title} (${obj.team}, ${obj.owner}) - ${obj.progressPercent}% | confidence ${obj.confidenceScore.toFixed(2)} (${obj.status})`,
		);
	}
	const markdownSummary = summaryLines.join('\n');

	// Pro Executive Markdown & RFC-4180 CSV
	let executiveMarkdown = '';
	let csvContent = '';
	if (isPro) {
		const execLines: string[] = [
			`# Executive OKR Review (${activeQuarter})`,
			'',
			`Overall progress stands at ${overallProgressPercent}% against ${quarterElapsedPercent}% quarter elapsed, with an average confidence score of ${overallConfidence.toFixed(2)} across ${objectiveCount} objectives and ${keyResultCount} key results.`,
			'',
			'## Team alignment rollup',
			'',
			'| Team | Objectives | KRs | Progress | Confidence | Gap vs Avg | At Risk / Off Track |',
			'| --- | ---: | ---: | ---: | ---: | ---: | ---: |',
		];
		for (const t of teamRollups) {
			const gap = `${t.alignmentGapPercent >= 0 ? '+' : ''}${t.alignmentGapPercent}%`;
			execLines.push(
				`| ${t.team} | ${t.objectiveCount} | ${t.keyResultCount} | ${t.averageProgressPercent}% | ${t.averageConfidence.toFixed(2)} | ${gap} | ${t.atRiskCount + t.offTrackCount} |`,
			);
		}
		if (quarterTrends.length > 0) {
			execLines.push('', '## Quarterly velocity trend', '');
			execLines.push('| Quarter | Objectives | KRs | Avg Progress | Avg Confidence |');
			execLines.push('| --- | ---: | ---: | ---: | ---: |');
			for (const q of quarterTrends) {
				execLines.push(
					`| ${q.quarter} | ${q.objectiveCount} | ${q.keyResultCount} | ${q.averageProgressPercent}% | ${q.averageConfidence.toFixed(2)} |`,
				);
			}
		}
		executiveMarkdown = execLines.join('\n');

		const csvHeader = [
			'quarter',
			'team',
			'owner',
			'objective',
			'key_result',
			'start',
			'current',
			'target',
			'unit',
			'progress_percent',
			'confidence_score',
			'status',
		].join(',');
		const csvRows: string[] = [csvHeader];
		for (const obj of filteredObjectives) {
			if (obj.keyResults.length === 0) {
				csvRows.push(
					[
						obj.quarter,
						obj.team,
						obj.owner,
						obj.title,
						'(Objective rollup)',
						0,
						obj.progressPercent,
						100,
						'%',
						obj.progressPercent,
						obj.confidenceScore.toFixed(2),
						obj.status,
					]
						.map(escapeCsvCell)
						.join(','),
				);
			} else {
				for (const kr of obj.keyResults) {
					csvRows.push(
						[
							kr.quarter,
							kr.team,
							kr.owner,
							obj.title,
							kr.title,
							kr.startValue,
							kr.currentValue,
							kr.targetValue,
							kr.unit,
							kr.progressPercent,
							kr.confidenceScore.toFixed(2),
							kr.status,
						]
							.map(escapeCsvCell)
							.join(','),
					);
				}
			}
		}
		csvContent = csvRows.join('\n');
	}

	return {
		viewName: parsedBase.viewName,
		activeQuarter,
		availableQuarters,
		quarterElapsedPercent,
		isPro,
		truncated,
		truncatedReason: reasons.join(' and '),
		totalObjectivesScanned,
		objectiveCount,
		keyResultCount,
		overallProgressPercent,
		overallConfidence,
		onTrackCount,
		atRiskCount,
		offTrackCount,
		objectives: filteredObjectives,
		teamRollups,
		quarterTrends,
		markdownSummary,
		executiveMarkdown,
		csvContent,
	};
}
