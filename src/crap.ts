import { analyzeFunctions, isSourceFile } from "./complexity.js";
import { matchesAny } from "./glob.js";
import { lineCoverage } from "./lcov.js";
import type {
  ChangedFile,
  CrapReport,
  FunctionScore,
  LineHits,
} from "./types.js";

/** Test files and generated code are not scored by default. */
export const DEFAULT_EXCLUDES = [
  "**/*.test.*",
  "**/*.spec.*",
  "**/__tests__/**",
  "**/__mocks__/**",
  "tests/**",
  "test/**",
  "**/fixtures/**",
  "**/*.config.*",
  "**/*.d.ts",
];

/** CRAP = complexity² × (1 − coverage)³ + complexity. */
export function crapScore(complexity: number, coverage: number): number {
  return complexity ** 2 * (1 - coverage) ** 3 + complexity;
}

export interface CrapInput {
  changedFiles: ChangedFile[];
  coverage: Map<string, LineHits>;
  readSource: (path: string) => string | null;
  threshold: number;
  excludes?: string[];
}

/**
 * Score every function the PR touched (any changed line inside it).
 * A function with no coverage data is scored as untested: that is exactly
 * the risk CRAP is meant to surface.
 */
export function scoreChangedFunctions(input: CrapInput): CrapReport {
  const excludes = input.excludes ?? DEFAULT_EXCLUDES;
  const functions: FunctionScore[] = [];
  const filesWithoutCoverage: string[] = [];

  for (const file of input.changedFiles) {
    if (file.isDeleted || file.changedLines.length === 0) continue;
    if (!isSourceFile(file.path) || matchesAny(file.path, excludes)) continue;

    const text = input.readSource(file.path);
    if (text === null) continue;

    const hits = input.coverage.get(file.path);
    if (!hits) filesWithoutCoverage.push(file.path);

    const changed = new Set(file.changedLines);
    for (const fn of analyzeFunctions(file.path, text)) {
      let touched = false;
      for (let n = fn.startLine; n <= fn.endLine && !touched; n += 1) {
        touched = changed.has(n);
      }
      if (!touched) continue;

      const coverage = hits
        ? lineCoverage(hits, fn.startLine, fn.endLine)
        : null;
      const crap = crapScore(fn.complexity, coverage ?? 0);
      functions.push({
        ...fn,
        file: file.path,
        coverage,
        crap,
        overThreshold: crap > input.threshold,
      });
    }
  }

  functions.sort((a, b) => b.crap - a.crap);
  return { threshold: input.threshold, functions, filesWithoutCoverage };
}

function pct(coverage: number | null): string {
  return coverage === null ? "no data" : `${Math.round(coverage * 100)}%`;
}

/** Markdown table for the job summary and the review guide. */
export function renderCrapMarkdown(report: CrapReport, limit = 15): string {
  const over = report.functions.filter((f) => f.overThreshold);
  const lines: string[] = [];
  lines.push(
    over.length === 0
      ? `**CRAP:** ✅ all ${report.functions.length} changed functions are at or below ${report.threshold}.`
      : `**CRAP:** ❌ ${over.length} of ${report.functions.length} changed functions are above ${report.threshold}.`,
  );
  if (report.functions.length > 0) {
    lines.push("");
    lines.push("| Function | CRAP | Complexity | Coverage |");
    lines.push("|---|---:|---:|---:|");
    for (const f of report.functions.slice(0, limit)) {
      const flag = f.overThreshold ? "❌ " : "";
      lines.push(
        `| ${flag}\`${f.file}:${f.startLine}\` ${f.name} | ${f.crap.toFixed(1)} | ${f.complexity} | ${pct(f.coverage)} |`,
      );
    }
    if (report.functions.length > limit) {
      lines.push(`\n…and ${report.functions.length - limit} more.`);
    }
  }
  if (report.filesWithoutCoverage.length > 0) {
    lines.push("");
    lines.push(
      `Not in the coverage report (scored as untested): ${report.filesWithoutCoverage.map((f) => `\`${f}\``).join(", ")}`,
    );
  }
  return lines.join("\n");
}
