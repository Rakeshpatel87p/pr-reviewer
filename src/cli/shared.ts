import { execFileSync } from "node:child_process";
import { appendFileSync, mkdirSync } from "node:fs";
import { parseUnifiedDiff } from "../diff.js";
import type { ChangedFile } from "../types.js";

export function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required environment variable ${name}`);
  return value;
}

export function outputDir(): string {
  const dir = process.env.OUTPUT_DIR || ".pr-review";
  mkdirSync(dir, { recursive: true });
  return dir;
}

export function git(args: string[], cwd = process.cwd()): string {
  return execFileSync("git", args, {
    cwd,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
}

/** The PR's diff against the merge base, without context lines. */
export function changedFiles(baseSha: string, headSha: string): ChangedFile[] {
  const diff = git([
    "diff",
    "--unified=0",
    "--no-color",
    "--no-renames",
    `${baseSha}...${headSha}`,
  ]);
  return parseUnifiedDiff(diff);
}

export function appendStepSummary(markdown: string): void {
  const path = process.env.GITHUB_STEP_SUMMARY;
  if (path) appendFileSync(path, `${markdown}\n`);
}

export function runMain(main: () => Promise<void> | void): void {
  Promise.resolve()
    .then(main)
    .catch((err: unknown) => {
      const message = err instanceof Error ? err.message : String(err);
      console.error(`::error::${message}`);
      process.exitCode = 1;
    });
}
