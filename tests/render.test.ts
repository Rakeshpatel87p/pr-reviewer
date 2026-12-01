import { describe, expect, it } from "vitest";
import { COMMENT_MARKER, renderReviewGuide } from "../src/render.js";
import { reviewSchema } from "../src/review-schema.js";

const base = {
  repo: "owner/app",
  headSha: "abcdef1234567890",
  risk: { tier: "medium" as const, reasons: ["Changes dependencies"] },
  acSource: "Trello card [X](https://trello.com/c/x)",
};

describe("renderReviewGuide", () => {
  it("maps each criterion to its code and tests, without verdicts", () => {
    const review = reviewSchema.parse({
      summary: "Adds a health endpoint.",
      acceptanceCriteria: [
        {
          criterion: "GET /health returns 200",
          implementation: [{ file: "src/health.ts", line: 12 }],
          tests: [
            { file: "tests/health.test.ts", line: 5, name: "returns 200" },
          ],
        },
        { criterion: "Fast | under 50ms", note: "no test found" },
      ],
      readThese: [
        { file: "src/health.ts", startLine: 10, endLine: 30, why: "New route" },
      ],
    });
    const md = renderReviewGuide({ ...base, review });

    expect(md.startsWith(COMMENT_MARKER)).toBe(true);
    expect(md).toContain("🟡 Medium");
    expect(md).toContain("### Where each acceptance criterion lives");
    expect(md).toContain(
      "[`src/health.ts:12`](https://github.com/owner/app/blob/abcdef1234567890/src/health.ts#L12)",
    );
    expect(md).toContain("tests/health.test.ts:5");
    expect(md).toContain("| Fast \\| under 50ms | — | — | no test found |");
    expect(md).toContain("src/health.ts:10-30");
    for (const verdict of ["✅", "❌", "⚠️ ", " met"]) {
      expect(md).not.toContain(verdict);
    }
    expect(md).not.toContain("CRAP");
  });

  it("still shows the risk tier when the agent produced nothing", () => {
    const md = renderReviewGuide({
      ...base,
      review: null,
      reviewError: "it didn't write review.json",
    });
    expect(md).toContain("didn't produce a usable review");
    expect(md).toContain("🟡 Medium");
    expect(md).not.toContain("### Where each acceptance criterion lives");
  });
});

describe("reviewSchema", () => {
  it("fills defaults for optional sections", () => {
    const review = reviewSchema.parse({ summary: "s" });
    expect(review.acceptanceCriteria).toEqual([]);
    expect(review.openQuestions).toEqual([]);
  });

  it("fills an AC's code, tests and note when the agent leaves them out", () => {
    const review = reviewSchema.parse({
      summary: "s",
      acceptanceCriteria: [{ criterion: "c" }],
    });
    expect(review.acceptanceCriteria[0]).toEqual({
      criterion: "c",
      implementation: [],
      tests: [],
      note: "",
    });
  });
});
