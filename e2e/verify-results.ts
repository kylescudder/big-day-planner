// Fails a full run that did not run every test, so a broken or emptied spec
// cannot pass as "0 failed". e2e/run.ts calls it after Playwright exits;
// filtered runs (any arguments to `bun run test:e2e`) are not checked.
import { readFileSync } from 'node:fs'

// The full suite runs at least this many tests (both projects). Raise it when
// tests are added; lower it only when a test is deliberately removed.
export const MINIMUM_TESTS = 50

type Stats = {
  expected: number
  unexpected: number
  flaky: number
  skipped: number
}

export function resultProblems(stats: Stats, minimum = MINIMUM_TESTS) {
  const problems: string[] = []
  if (stats.unexpected) problems.push(`${stats.unexpected} failed`)
  if (stats.flaky) problems.push(`${stats.flaky} flaky`)
  if (stats.skipped) problems.push(`${stats.skipped} skipped`)
  if (stats.expected < minimum)
    problems.push(`${stats.expected} passed, expected at least ${minimum}`)
  return problems
}

export function verifyResults(file: string) {
  let stats: Stats
  try {
    stats = (JSON.parse(readFileSync(file, 'utf8')) as { stats: Stats }).stats
  } catch {
    return [`no Playwright results at ${file}`]
  }
  return resultProblems(stats)
}
