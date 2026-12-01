/**
 * CRAP gate for the functions a PR changed.
 *
 * Env: BASE_SHA (required), HEAD_SHA (default HEAD), LCOV_PATH (default
 * coverage/lcov.info), CRAP_THRESHOLD (default 30), CRAP_MODE (warn|block,
 * default warn), CRAP_EXCLUDE (globs, replaces the defaults), OUTPUT_DIR.
 * Writes OUTPUT_DIR/crap-report.json and crap.md.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  DEFAULT_EXCLUDES,
  renderCrapMarkdown,
  scoreChangedFunctions,
} from "../crap.js";
import { parseList } from "../glob.js";
import { parseLcov } from "../lcov.js";
import {
  appendStepSummary,
  changedFiles,
  outputDir,
  requireEnv,
  runMain,
} from "./shared.js";

runMain(() => {
  const baseSha = requireEnv("BASE_SHA");
  const headSha = process.env.HEAD_SHA || "HEAD";
  const lcovPath = process.env.LCOV_PATH || "coverage/lcov.info";
  const threshold = Number(process.env.CRAP_THRESHOLD || "30");
  const mode = process.env.CRAP_MODE || "warn";
  const excludes = parseList(process.env.CRAP_EXCLUDE);
  if (!Number.isFinite(threshold) || threshold <= 0) {
    throw new Error(`CRAP_THRESHOLD must be a positive number`);
  }
  if (mode !== "warn" && mode !== "block") {
    throw new Error(`CRAP_MODE must be "warn" or "block", got "${mode}"`);
  }
  if (!existsSync(lcovPath)) {
    throw new Error(
      `No coverage report at ${lcovPath}. Make the coverage command write lcov (e.g. vitest --coverage.reporter=lcov, jest --coverageReporters=lcov).`,
    );
  }

  const root = process.cwd();
  const report = scoreChangedFunctions({
    changedFiles: changedFiles(baseSha, headSha),
    coverage: parseLcov(readFileSync(lcovPath, "utf8"), root),
    readSource: (path) => {
      const abs = join(root, path);
      return existsSync(abs) ? readFileSync(abs, "utf8") : null;
    },
    threshold,
    excludes: excludes.length > 0 ? excludes : DEFAULT_EXCLUDES,
  });

  const dir = outputDir();
  const markdown = renderCrapMarkdown(report);
  writeFileSync(join(dir, "crap-report.json"), JSON.stringify(report, null, 2));
  writeFileSync(join(dir, "crap.md"), markdown);
  appendStepSummary(`## CRAP (changed functions)\n\n${markdown}`);
  console.log(markdown);

  const over = report.functions.filter((f) => f.overThreshold);
  for (const f of over) {
    const level = mode === "block" ? "error" : "warning";
    console.log(
      `::${level} file=${f.file},line=${f.startLine}::${f.name} has CRAP ${f.crap.toFixed(1)} (complexity ${f.complexity}, coverage ${f.coverage === null ? "none" : Math.round(f.coverage * 100) + "%"}). Add tests or split it.`,
    );
  }
  if (mode === "block" && over.length > 0) process.exitCode = 1;
});
