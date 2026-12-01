import { matchesAny } from "./glob.js";
import type { ChangedFile, CrapReport, RiskAssessment } from "./types.js";

/** Paths where a mistake is expensive, unless the repo overrides them. */
export const DEFAULT_HIGH_RISK_PATHS = [
  "**/migrations/**",
  "**/*.sql",
  "**/auth/**",
  "**/*auth*.*",
  "**/security/**",
  "**/payments/**",
  "**/.github/workflows/**",
  "**/Dockerfile",
  "Dockerfile",
  ".github/workflows/**",
];

const DEPENDENCY_FILES = [
  "package.json",
  "**/package.json",
  "yarn.lock",
  "package-lock.json",
  "pnpm-lock.yaml",
];

const TOOLING_CONFIG = [
  "**/eslint.config.*",
  "eslint.config.*",
  "**/.eslintrc*",
  ".eslintrc*",
  "**/tsconfig*.json",
  "tsconfig*.json",
  "**/.prettierrc*",
  ".prettierrc*",
  "**/jest.config.*",
  "jest.config.*",
  "**/vitest.config.*",
  "vitest.config.*",
  "**/babel.config.*",
  "babel.config.*",
];

const LARGE_PR_LINES = 400;
const MEDIUM_PR_LINES = 150;

/**
 * A deterministic risk tier, so routing never depends on the LLM.
 * High: risky paths, CRAP failures or a large diff. Medium: dependency or
 * tooling changes, or a medium diff. Otherwise low.
 */
export function assessRisk(
  files: ChangedFile[],
  crap: CrapReport | null,
  highRiskPaths: string[] = DEFAULT_HIGH_RISK_PATHS,
): RiskAssessment {
  const high: string[] = [];
  const medium: string[] = [];

  const risky = files.filter((f) => matchesAny(f.path, highRiskPaths));
  if (risky.length > 0) {
    high.push(
      `Touches high-risk paths: ${risky.map((f) => `\`${f.path}\``).join(", ")}`,
    );
  }

  const overCrap = crap?.functions.filter((f) => f.overThreshold) ?? [];
  if (overCrap.length > 0) {
    high.push(
      `${overCrap.length} changed function(s) above the CRAP threshold`,
    );
  }

  const lines = files
    .filter((f) => !matchesAny(f.path, DEPENDENCY_FILES))
    .reduce((sum, f) => sum + f.added + f.removed, 0);
  if (lines > LARGE_PR_LINES) {
    high.push(`${lines} lines changed (over ${LARGE_PR_LINES})`);
  } else if (lines > MEDIUM_PR_LINES) {
    medium.push(`${lines} lines changed (over ${MEDIUM_PR_LINES})`);
  }

  const deps = files.filter((f) => matchesAny(f.path, DEPENDENCY_FILES));
  if (deps.length > 0) {
    medium.push(
      `Changes dependencies: ${deps.map((f) => `\`${f.path}\``).join(", ")}`,
    );
  }

  const tooling = files.filter((f) => matchesAny(f.path, TOOLING_CONFIG));
  if (tooling.length > 0) {
    medium.push(
      `Changes lint/test/build config: ${tooling.map((f) => `\`${f.path}\``).join(", ")}`,
    );
  }

  if (high.length > 0) return { tier: "high", reasons: [...high, ...medium] };
  if (medium.length > 0) return { tier: "medium", reasons: medium };
  return {
    tier: "low",
    reasons: [`${lines} lines changed, no risky paths or failed gates`],
  };
}
