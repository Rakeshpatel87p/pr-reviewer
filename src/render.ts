import type { Review } from "./review-schema.js";
import type { RiskAssessment } from "./types.js";

export const COMMENT_MARKER = "<!-- pr-reviewer:review-guide -->";

export interface RenderInput {
  /** owner/name */
  repo: string;
  headSha: string;
  risk: RiskAssessment;
  /** null when the LLM step failed or produced invalid output. */
  review: Review | null;
  reviewError?: string;
  acSource: string;
}

const TIER_BADGE = {
  low: "🟢 Low",
  medium: "🟡 Medium",
  high: "🔴 High",
} as const;

const TIER_ADVICE = {
  low: "Light pass: read the summary and the hunks under **Read these**.",
  medium: "Normal review of the **Read these** hunks; skim the rest.",
  high: "Full review. Start with **Read these**, then the risk reasons below.",
} as const;

function link(
  input: RenderInput,
  file: string,
  line?: number | null,
  end?: number | null,
): string {
  const base = `https://github.com/${input.repo}/blob/${input.headSha}/${file}`;
  if (!line) return `[\`${file}\`](${base})`;
  const anchor = end && end > line ? `#L${line}-L${end}` : `#L${line}`;
  const label =
    end && end > line ? `${file}:${line}-${end}` : `${file}:${line}`;
  return `[\`${label}\`](${base}${anchor})`;
}

/** Keep table cells on one line and stop stray pipes breaking the table. */
function cell(text: string): string {
  return text.replace(/\|/g, "\\|").replace(/\s*\n\s*/g, " ");
}

function renderAcceptanceCriteria(input: RenderInput, review: Review): string {
  if (review.acceptanceCriteria.length === 0) {
    return `_No acceptance criteria found (${input.acSource})._`;
  }
  const rows = review.acceptanceCriteria.map((ac) => {
    const impl =
      ac.implementation.map((l) => link(input, l.file, l.line)).join("<br>") ||
      "—";
    const tests =
      ac.tests
        .map(
          (t) =>
            `${link(input, t.file, t.line)}${t.name ? ` ${cell(t.name)}` : ""}`,
        )
        .join("<br>") || "—";
    return `| ${cell(ac.criterion)} | ${impl} | ${tests} | ${cell(ac.note)} |`;
  });
  return [
    `Where each criterion lives in this PR. Source: ${input.acSource}.`,
    "",
    "| Criterion | Code | Tests | Note |",
    "|---|---|---|---|",
    ...rows,
  ].join("\n");
}

/** The sticky PR comment: the change laid out for a human reviewer. */
export function renderReviewGuide(input: RenderInput): string {
  const out: string[] = [COMMENT_MARKER, "## 🧭 Review guide", ""];
  const { review } = input;

  out.push(
    `**Risk:** ${TIER_BADGE[input.risk.tier]} · ${TIER_ADVICE[input.risk.tier]}`,
  );
  for (const reason of input.risk.reasons) out.push(`- ${reason}`);
  out.push("");

  if (!review) {
    out.push(
      `> ⚠️ The review agent didn't produce a usable review${input.reviewError ? `: ${input.reviewError}` : ""}. Review this PR as usual.`,
      "",
    );
  } else {
    out.push(review.summary, "");

    out.push(
      "### Where each acceptance criterion lives",
      "",
      renderAcceptanceCriteria(input, review),
      "",
    );

    if (review.readThese.length > 0) {
      out.push("### Read these");
      for (const r of review.readThese) {
        out.push(`- ${link(input, r.file, r.startLine, r.endLine)}: ${r.why}`);
      }
      out.push("");
    }

    if (review.behaviorChanges.length > 0) {
      out.push("### Behavior change", "", "| Before | After |", "|---|---|");
      for (const b of review.behaviorChanges) {
        out.push(`| ${cell(b.before)} | ${cell(b.after)} |`);
      }
      out.push("");
    }

    if (review.openQuestions.length > 0) {
      out.push("### Open questions for you");
      for (const q of review.openQuestions) out.push(`- ${q}`);
      out.push("");
    }
  }

  if (review && review.skimThese.length > 0) {
    out.push("<details><summary>Skim these</summary>", "");
    for (const s of review.skimThese)
      out.push(`- ${link(input, s.file)}: ${s.why}`);
    out.push("", "</details>", "");
  }

  out.push(
    `<sub>Updated for ${input.headSha.slice(0, 7)} by pr-reviewer. It lays out the change; it doesn't grade it.</sub>`,
  );
  return out.join("\n");
}
