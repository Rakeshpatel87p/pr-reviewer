import { isAbsolute, relative, resolve } from "node:path";
import type { LineHits } from "./types.js";

/**
 * Parse an lcov report into line hits per file. Paths are made relative to
 * `repoRoot`, so they match `git diff` paths whether the report used absolute
 * or relative `SF:` entries.
 */
export function parseLcov(
  report: string,
  repoRoot: string,
): Map<string, LineHits> {
  const files = new Map<string, LineHits>();
  let current: LineHits | null = null;

  for (const raw of report.split("\n")) {
    const line = raw.trim();
    if (line.startsWith("SF:")) {
      const sf = line.slice(3);
      const abs = isAbsolute(sf) ? sf : resolve(repoRoot, sf);
      const rel = relative(repoRoot, abs).split("\\").join("/");
      current = files.get(rel) ?? new Map();
      files.set(rel, current);
    } else if (line.startsWith("DA:") && current) {
      const [lineNo, hits] = line.slice(3).split(",");
      const n = Number(lineNo);
      const h = Number(hits);
      if (Number.isFinite(n) && Number.isFinite(h)) {
        current.set(n, (current.get(n) ?? 0) + h);
      }
    } else if (line === "end_of_record") {
      current = null;
    }
  }
  return files;
}

/** Share of instrumented lines in [start, end] that ran, or null if none. */
export function lineCoverage(
  hits: LineHits,
  startLine: number,
  endLine: number,
): number | null {
  let total = 0;
  let covered = 0;
  for (let n = startLine; n <= endLine; n += 1) {
    const h = hits.get(n);
    if (h === undefined) continue;
    total += 1;
    if (h > 0) covered += 1;
  }
  return total === 0 ? null : covered / total;
}
