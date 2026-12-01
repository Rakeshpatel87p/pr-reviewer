/**
 * Validates the agent's review.json and renders OUTPUT_DIR/comment.md.
 * A missing or invalid review still renders: risk and gates are always shown.
 *
 * Env: REPO (owner/name), HEAD_SHA, OUTPUT_DIR.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { renderReviewGuide } from "../render.js";
import { reviewSchema } from "../review-schema.js";
import type { Review } from "../review-schema.js";
import type { CrapReport, RiskAssessment } from "../types.js";
import { appendStepSummary, outputDir, requireEnv, runMain } from "./shared.js";

function readJson(path: string): unknown {
  return existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : null;
}

runMain(() => {
  const repo = requireEnv("REPO");
  const headSha = requireEnv("HEAD_SHA");
  const dir = outputDir();

  let review: Review | null = null;
  let reviewError: string | undefined;
  const reviewPath = join(dir, "review.json");
  if (!existsSync(reviewPath)) {
    reviewError = "it didn't write review.json";
  } else {
    try {
      const parsed = reviewSchema.safeParse(readJson(reviewPath));
      if (parsed.success) {
        review = parsed.data;
      } else {
        reviewError = `review.json didn't match the schema (${parsed.error.issues
          .slice(0, 3)
          .map((i) => `${i.path.join(".")}: ${i.message}`)
          .join("; ")})`;
      }
    } catch {
      reviewError = "review.json isn't valid JSON";
    }
  }

  const risk = (readJson(join(dir, "risk.json")) as RiskAssessment | null) ?? {
    tier: "high",
    reasons: ["Risk wasn't computed"],
  };
  const crap = readJson(join(dir, "crap-report.json")) as CrapReport | null;
  const acSourcePath = join(dir, "ac-source.txt");
  const acSource = existsSync(acSourcePath)
    ? readFileSync(acSourcePath, "utf8")
    : "the PR description";

  const markdown = renderReviewGuide({
    repo,
    headSha,
    risk,
    crap,
    review,
    reviewError,
    acSource,
  });
  writeFileSync(join(dir, "comment.md"), markdown);
  appendStepSummary(markdown);
  if (reviewError) console.log(`::warning::Review agent: ${reviewError}`);
});
