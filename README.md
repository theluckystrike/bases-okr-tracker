# Bases OKR Tracker

Bases OKR Tracker reads your Obsidian Bases `.base` files and goal notes to compute quarterly OKR progress, automatic confidence scores, and team alignment rollups right inside your vault. Everything runs locally on your Markdown files with zero cloud sync and zero telemetry.

<img src="https://raw.githubusercontent.com/theluckystrike/bases-okr-tracker/HEAD/docs/bases-okr-tracker.gif" alt="Bases OKR Tracker cycling through quarterly objective progress bars, confidence badges, and team alignment rollups" width="720">

## Features

### Quarterly OKR and key-result rollups over Bases files

<img src="https://raw.githubusercontent.com/theluckystrike/bases-okr-tracker/HEAD/docs/okr-confidence-dashboard.png" alt="Bases OKR Tracker dashboard showing weighted key-result bars and automatic confidence badges" width="720">

Spreadsheets go stale the moment a sprint gets busy. Teams copy numbers into slide decks on Friday afternoon, and nobody trusts the status color by Monday morning.

Bases OKR Tracker reads your `.base` YAML filters, folder scopes, and tag scopes straight from Obsidian. You can link dedicated key-result notes via `objective: "[[Ship Q4 Platform]]"` or write inline `- [ ] KR: Reach 400 teams (310/400 teams)` checkboxes inside an objective note. Weighted averages roll every key result up to its parent objective automatically, including downward targets like p99 latency or support ticket reduction.

The free MIT core tracks up to 5 objectives in your active quarter, renders live `bases-okr-tracker` code block embeds, supports one-click `+10%` progress bumps on key-result notes, and copies Markdown summaries to your clipboard.

### Automatic confidence scoring and team alignment rollups

<img src="https://raw.githubusercontent.com/theluckystrike/bases-okr-tracker/HEAD/docs/okr-team-alignment.png" alt="Bases OKR Tracker team alignment rollups comparing average progress and confidence across teams" width="720">

Raw percentages hide whether a goal is actually behind schedule. Reaching 40% in week two feels great. Reaching 40% in week eleven means the quarter is slipping.

Bases OKR Tracker compares each key result against your configured quarter elapsed percentage and assigns an automatic confidence score from `0.00` to `1.00`. Scores at `0.70` or higher show as on track, scores from `0.45` to `0.69` flag as at risk, and anything lower highlights as off track. If an owner writes an explicit `confidence` property during a weekly check-in, the engine blends it with objective pace so gut feelings stay grounded in real numbers.

Team alignment rollups group every objective by `team` or `department` and calculate each group's average progress, confidence, and gap against the company average. You see which teams need help without chasing status updates.

### Pro multi-quarter velocity and executive export

<img src="https://raw.githubusercontent.com/theluckystrike/bases-okr-tracker/HEAD/docs/okr-pro-executive-export.png" alt="Bases OKR Tracker Pro executive scorecard and multi-quarter velocity trend table" width="720">

Growing teams outgrow a single-quarter view fast. You need to see whether Platform improved from Q2 to Q4 and hand leadership a clean CSV without reformatting tables by hand.

NoteMods Pro raises the cap from 5 objectives and 1 quarter to 100 objectives across 12 quarters. Pro computes quarter-over-quarter velocity trends, builds an executive Markdown scorecard with team alignment gaps, and writes RFC-4180 CSV tables directly into your configured vault export folder.

## Install

Install Bases OKR Tracker directly in Obsidian using BRAT or manual release download.

1. Open Settings, go to Community plugins, and install BRAT if you don't already have it.
2. Open BRAT settings, select Add Beta plugin, and enter `theluckystrike/bases-okr-tracker`.
3. Enable Bases OKR Tracker under Community plugins and open the command palette to run `Open OKR tracker dashboard`.

## Usage

Add YAML frontmatter to an objective note and either add inline KR checkboxes or link separate key-result notes.

```yaml
---
type: objective
quarter: 2026-Q4
team: Platform
owner: Maya
---
- [ ] KR: Cut p99 latency under 200ms (82/100 %)
- [x] KR: Ship zero-downtime deploys (10/10 releases)
```

Embed a live OKR view inside any leadership note with a `bases-okr-tracker` code block. You can paste a `.base` YAML snippet inside the block to restrict the view by folder, tag, or quarter.

```bases-okr-tracker
views:
  - type: table
    name: Q4 Platform OKRs
    filters:
      and:
        - file.inFolder("OKRs")
        - file.hasTag("okr")
        - quarter == "2026-Q4"
```

## Settings

Open Settings and select Bases OKR Tracker to set your vault defaults. Scope folder and Scope tag limit which notes the plugin scans when no `.base` snippet is supplied. Active quarter lets you pin a specific period like `2026-Q4`, or leave it blank to focus on your latest quarter automatically.

Quarter elapsed percent controls how strict automatic confidence scoring behaves as the quarter moves forward. Export folder sets where NoteMods Pro writes executive Markdown scorecards and RFC-4180 CSV files.

## FAQ

### Does Bases OKR Tracker modify my notes automatically

No. Scanning frontmatter, rolling up weighted key results, and scoring confidence are strictly read-only. The plugin only edits a key-result note when you click `+10%` inside the dashboard modal.

### Can I track downward metrics like latency or churn

Yes. Add `direction: decrease` to a key-result note alongside `start`, `current`, and `target`. Moving from `800` down to `500` toward a target of `200` scores cleanly as `50%`.

### How does automatic confidence scoring handle check-ins

The engine compares actual progress to your quarter elapsed percentage and derives a `0.00` to `1.00` score. When a note also includes an explicit `confidence` number, the plugin blends 60% pace score with 40% check-in confidence.

### What is included in Free vs NoteMods Pro

The free MIT core handles weighted OKR rollups, inline and linked key results, automatic confidence scoring, team alignment cards, and clipboard Markdown summaries for up to 5 objectives in 1 quarter with no account required. NoteMods Pro costs $29 once (Tier 2, next $49, final $79) or $9 a month, and one sponsorship turns on Pro across every NoteMods plugin.

- [Sponsor $29 once on GitHub Sponsors](https://github.com/sponsors/theluckystrike/sponsorships?tier_id=690565&frequency=one-time) for lifetime Tier 2 Pro access.
- [Sponsor $9/mo on GitHub Sponsors](https://github.com/sponsors/theluckystrike/sponsorships?tier_id=690564&frequency=recurring) for monthly Pro access (cancel anytime).

## Payment, account and network

The core features are free. Pro features need a GitHub Sponsors sponsorship of theluckystrike: $9 a month or more, or $29 once. A total payment of $29 meets the payment requirement for Pro without further payment. Sign-in and the checks below still apply. Your notes stay readable and editable with or without Pro.

[One payment turns on Pro in every NoteMods plugin](https://notemods.com/pro/).

GitHub handles the payment. Sponsor at https://notemods.com/pro/go?p=bases-okr-tracker&s=readme. You need no account for the free features. Pro needs the GitHub account that sponsors.

Until you select "Sign in with GitHub" in the settings, Bases OKR Tracker makes no network requests. Sign in uses the GitHub device flow. Bases OKR Tracker sends its public client ID and the scope `read:user` to `https://github.com/login/device/code` and shows you a code. While you enter the code at https://github.com/login/device, it asks `https://github.com/login/oauth/access_token` every few seconds to check the sign-in status. The scope permits profile reads only. GitHub needs this access to show the sponsorship tier. It grants no repository scope and no write access.

After sign in, Bases OKR Tracker sends one query to `https://api.github.com/graphql`. It checks if the signed-in account sponsors theluckystrike. It asks for the tier and the total payment to theluckystrike. The plugin reuses a successful check for 7 days. Failed checks can retry after 6 hours. Select Refresh to request an earlier check. It sends no note content, file names or other vault data, and it has no telemetry.

After a successful check, Pro can work offline for up to 14 days. Sign out or a negative sponsorship answer turns Pro off. The plugin stores the GitHub token through the secret storage API of Obsidian. It does not put the token in its saved settings or its local sponsorship data. The local storage of this device keeps your GitHub login, the tier and the time of the last check. Sign out clears the token. You can also revoke the access in your GitHub settings, under Applications.

## Support

Report bugs or request OKR features on the [Bases OKR Tracker GitHub repository](https://github.com/theluckystrike/bases-okr-tracker/issues). You can also browse the full [NoteMods documentation](https://notemods.com/docs/bases-okr-tracker/) and starter vault templates at [notemods.com](https://notemods.com/starter-vault/).
