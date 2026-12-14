import { appendFileSync } from 'node:fs'
import path from 'node:path'
import type { Reporter } from 'vitest/reporters'
import type { TestModule } from 'vitest/node'
import { summarise } from './duration-report'

/**
 * Prints per-file durations after the integration run and appends them to the GitHub job summary.
 * INTEGRATION_FILE_BUDGET_MS sets the budget (default 60000); INTEGRATION_FILE_BUDGET_ENFORCE=1 turns an
 * over-budget file into a failing exit code instead of a warning.
 */
export default class DurationReporter implements Reporter {
  onTestRunEnd(modules: ReadonlyArray<TestModule>) {
    const budget = Number(process.env.INTEGRATION_FILE_BUDGET_MS ?? 60_000)
    const timings = modules.map((m) => ({
      file: path.basename(m.moduleId),
      ms: m.diagnostic().duration,
      state: m.state(),
    }))
    const { markdown, overBudget } = summarise(timings, Number.isFinite(budget) ? budget : 60_000)
    console.log(`\n${markdown}`)
    const summaryFile = process.env.GITHUB_STEP_SUMMARY
    if (summaryFile) {
      try {
        appendFileSync(summaryFile, `${markdown}\n`)
      } catch {
        // the summary is a convenience, never a failure
      }
    }
    if (overBudget.length > 0) {
      const names = overBudget.map((t) => `${t.file} (${(t.ms / 1000).toFixed(0)} s)`).join(', ')
      console.error(`Files over the duration budget: ${names}`)
      if (process.env.INTEGRATION_FILE_BUDGET_ENFORCE === '1') process.exitCode = 1
    }
  }
}
