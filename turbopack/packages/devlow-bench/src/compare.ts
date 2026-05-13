import picocolors from 'picocolors'
import { SnapshotRow } from './snapshot.js'
import { mannWhitneyU, mean as statsMean, welchsTTest } from './statistics.js'
import { formatUnit } from './units.js'

const { bold, dim, underline } = picocolors

export interface SampleGroup {
  scenario: string
  variant: string
  metric: string
  unit: string
  samples: number[]
}

// Groups SnapshotRows into per-(scenario, variant, metric) sample arrays.
// Skips rows whose value is non-finite (e.g. failed CSV parse).
export function groupRows(rows: SnapshotRow[]): Map<string, SampleGroup> {
  const out = new Map<string, SampleGroup>()
  for (const r of rows) {
    if (!Number.isFinite(r.value)) continue
    const key = makeKey(r.scenario, r.variant, r.metric)
    let group = out.get(key)
    if (!group) {
      group = {
        scenario: r.scenario,
        variant: r.variant,
        metric: r.metric,
        unit: r.unit,
        samples: [],
      }
      out.set(key, group)
    }
    group.samples.push(r.value)
  }
  return out
}

export function makeKey(
  scenario: string,
  variant: string,
  metric: string
): string {
  return `${scenario}\x00${variant}\x00${metric}`
}

// Prints the comparison table comparing baseline (A) to current (B).
// Reports series only in one side and unit mismatches separately.
export function printComparison(
  baseline: Map<string, SampleGroup>,
  current: Map<string, SampleGroup>,
  options: { baselineLabel: string; currentLabel?: string } = {
    baselineLabel: 'baseline',
  }
): void {
  const { baselineLabel, currentLabel } = options
  console.log()
  if (currentLabel) {
    console.log(
      bold(underline(`Comparison: ${baselineLabel} → ${currentLabel}`))
    )
  } else {
    console.log(bold(underline(`Comparison vs baseline: ${baselineLabel}`)))
  }

  const rows: string[][] = []
  const onlyInCurrent: string[] = []
  const onlyInBaseline: string[] = []
  const skippedMismatch: string[] = []

  for (const [key, cur] of current) {
    const base = baseline.get(key)
    if (!base) {
      onlyInCurrent.push(`${cur.scenario} · ${cur.variant} · ${cur.metric}`)
      continue
    }
    if (base.unit !== cur.unit) {
      skippedMismatch.push(
        `${cur.scenario} · ${cur.variant} · ${cur.metric} (baseline=${base.unit}, current=${cur.unit})`
      )
      continue
    }
    rows.push(formatRow(base, cur))
  }
  for (const [key, base] of baseline) {
    if (!current.has(key)) {
      onlyInBaseline.push(`${base.scenario} · ${base.variant} · ${base.metric}`)
    }
  }

  if (rows.length > 0) {
    const header = [
      'Scenario · Variant',
      'Metric',
      'Baseline (n)',
      'Current (n)',
      'Δ mean',
      'Δ%',
      "Welch's t",
      'df',
      "Welch's p",
      'MWU U',
      'MWU p',
    ]
    printTable(header, rows)
  } else {
    console.log(
      dim(
        'No matching (scenario, variant, metric) tuples between current and baseline.'
      )
    )
  }

  if (onlyInCurrent.length > 0) {
    console.log(
      dim(
        `Only in current (${onlyInCurrent.length}): ${onlyInCurrent.slice(0, 5).join(', ')}${onlyInCurrent.length > 5 ? '…' : ''}`
      )
    )
  }
  if (onlyInBaseline.length > 0) {
    console.log(
      dim(
        `Only in baseline (${onlyInBaseline.length}): ${onlyInBaseline.slice(0, 5).join(', ')}${onlyInBaseline.length > 5 ? '…' : ''}`
      )
    )
  }
  if (skippedMismatch.length > 0) {
    console.log(
      dim(
        `Skipped due to unit mismatch (${skippedMismatch.length}): ${skippedMismatch.join(', ')}`
      )
    )
  }
}

function formatRow(base: SampleGroup, cur: SampleGroup): string[] {
  const bMean = statsMean(base.samples)
  const cMean = statsMean(cur.samples)
  const delta = cMean - bMean
  const deltaPct = bMean === 0 ? NaN : (delta / bMean) * 100
  const welchs = welchsTTest(base.samples, cur.samples)
  const mwu = mannWhitneyU(base.samples, cur.samples)
  return [
    `${base.scenario} · ${base.variant}`,
    base.metric,
    `${formatUnit(bMean, base.unit)} (${base.samples.length})`,
    `${formatUnit(cMean, cur.unit)} (${cur.samples.length})`,
    formatDelta(delta, base.unit),
    Number.isFinite(deltaPct) ? `${deltaPct.toFixed(1)}%` : 'n/a',
    formatNum(welchs.t, 3),
    formatNum(welchs.df, 2),
    formatP(welchs.p),
    String(mwu.u),
    formatP(mwu.p),
  ]
}

function formatDelta(d: number, unit: string): string {
  if (!Number.isFinite(d)) return 'n/a'
  const sign = d > 0 ? '+' : ''
  return `${sign}${formatUnit(d, unit)}`
}

function formatNum(n: number, digits: number): string {
  if (!Number.isFinite(n)) return String(n)
  return n.toFixed(digits)
}

function formatP(p: number): string {
  if (!Number.isFinite(p)) return String(p)
  if (p === 0) return '0'
  if (p < 1e-4) return p.toExponential(2)
  return p.toFixed(4)
}

function printTable(header: string[], rows: string[][]) {
  const widths = header.map((h) => h.length)
  for (const r of rows) {
    for (let i = 0; i < r.length; i++) {
      if (r[i].length > widths[i]) widths[i] = r[i].length
    }
  }
  const pad = (s: string, w: number) => s + ' '.repeat(w - s.length)
  const line = (cells: string[]) =>
    '| ' + cells.map((c, i) => pad(c, widths[i])).join(' | ') + ' |'
  const sep = '|' + widths.map((w) => '-'.repeat(w + 2)).join('|') + '|'
  console.log(line(header))
  console.log(sep)
  for (const r of rows) console.log(line(r))
}
