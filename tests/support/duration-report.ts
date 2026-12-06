// Per-file duration summary and budget for the integration suite (audit Q-05).
// The files share one database and run in filename order, so a slow file is a regression worth seeing even when
// it passes inside the 180 s per-test timeout. `summarise` is pure so it can be unit tested.
export interface FileTiming {
  file: string
  ms: number
  state: string
}

export interface DurationSummary {
  markdown: string
  overBudget: FileTiming[]
}

export function summarise(timings: FileTiming[], budgetMs: number, overrides: Record<string, number> = {}): DurationSummary {
  const sorted = [...timings].sort((a, b) => b.ms - a.ms)
  const limitFor = (file: string) => overrides[file] ?? budgetMs
  const overBudget = sorted.filter((t) => t.ms > limitFor(t.file))
  const total = sorted.reduce((sum, t) => sum + t.ms, 0)
  const rows = sorted.map((t) => {
    const flag = t.ms > limitFor(t.file) ? 'OVER BUDGET' : ''
    return `| ${t.file} | ${(t.ms / 1000).toFixed(1)} | ${t.state} | ${flag} |`
  })
  const markdown = [
    '### Integration file durations',
    '',
    `Budget per file: ${(budgetMs / 1000).toFixed(0)} s. Total: ${(total / 1000).toFixed(1)} s over ${sorted.length} files.`,
    '',
    '| File | Seconds | State | Budget |',
    '| --- | ---: | --- | --- |',
    ...rows,
    '',
  ].join('\n')
  return { markdown, overBudget }
}
