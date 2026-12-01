import { describe, expect, it } from "vitest";
import { COMMENT_MARKER, renderReviewGuide } from "../src/render.js";
import { reviewSchema } from "../src/review-schema.js";

const base = {
  repo: "owner/app",
  headSha: "abcdef1234567890",
  risk: { tier: "medium" as const, reasons: ["Changes dependencies"] },
  crap: { threshold: 30, functions: [], filesWithoutCoverage: [] },
  acSource: "Trello card [X](https://trello.com/c/x)",
};

describe("renderReviewGuide", () => {
  it("renders the AC table with links, read-these and the already-checked list", () => {
    const review = reviewSchema.parse({
      summary: "Adds a health endpoint.",
      acceptanceCriteria: [
        {
          criterion: "GET /health returns 200",
          status: "met",
          implementation: [{ file: "src/health.ts", line: 12 }],
          tests: [
            { file: "tests/health.test.ts", line: 5, name: "returns 200" },
          ],
          note: "",
        },
        {
          criterion: "Fast | under 50ms",
          status: "unclear",
          note: "No perf test",
        },
      ],
      readThese: [
        { file: "src/health.ts", startLine: 10, endLine: 30, why: "New route" },
      ],
    });
    const md = renderReviewGuide({ ...base, review });

    expect(md.startsWith(COMMENT_MARKER)).toBe(true);
    expect(md).toContain("🟡 Medium");
    expect(md).toContain("1/2 met");
    expect(md).toContain(
      "[`src/health.ts:12`](https://github.com/owner/app/blob/abcdef1234567890/src/health.ts#L12)",
    );
    expect(md).toContain("Fast \\| under 50ms");
    expect(md).toContain("src/health.ts:10-30");
    expect(md).toContain("Already checked, no need to re-verify");
    expect(md).toContain("CRAP gate");
  });

  it("still shows risk and gates when the agent produced nothing", () => {
    const md = renderReviewGuide({
      ...base,
      review: null,
      reviewError: "it didn't write review.json",
    });
    expect(md).toContain("didn't produce a usable review");
    expect(md).toContain("Quality gate");
    expect(md).not.toContain("### Acceptance criteria");
  });
});

describe("reviewSchema", () => {
  it("fills defaults for optional sections", () => {
    const review = reviewSchema.parse({ summary: "s" });
    expect(review.acceptanceCriteria).toEqual([]);
    expect(review.openQuestions).toEqual([]);
  });

  it("rejects an unknown AC status", () => {
    const result = reviewSchema.safeParse({
      summary: "s",
      acceptanceCriteria: [{ criterion: "c", status: "maybe" }],
    });
    expect(result.success).toBe(false);
  });
});
