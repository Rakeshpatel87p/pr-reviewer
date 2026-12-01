/**
 * Gathers what the review agent needs into OUTPUT_DIR/context.md, and
 * computes the deterministic risk tier (risk.json).
 *
 * Env: BASE_SHA, HEAD_SHA, PR_TITLE, PR_BODY, OUTPUT_DIR, HIGH_RISK_PATHS,
 * PRINCIPLES_FILES, TRELLO_API_KEY + TRELLO_TOKEN (optional).
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseList } from "../glob.js";
import { DEFAULT_HIGH_RISK_PATHS, assessRisk } from "../risk.js";
import {
  extractAcceptanceCriteria,
  fetchCard,
  findCardShortLink,
} from "../trello.js";
import type { CrapReport } from "../types.js";
import { renderCrapMarkdown } from "../crap.js";
import { changedFiles, outputDir, requireEnv, runMain } from "./shared.js";

const DEFAULT_PRINCIPLES = [
  "CLAUDE.md",
  ".claude/CLAUDE.md",
  "ARCHITECTURE.md",
  "docs/architecture.md",
  "docs/ARCHITECTURE.md",
  "docs/adr",
  "docs/decisions",
];

interface AcceptanceCriteriaSource {
  criteria: string[];
  source: string;
  cardText: string | null;
}

async function loadAcceptanceCriteria(
  prBody: string,
): Promise<AcceptanceCriteriaSource> {
  const shortLink = findCardShortLink(prBody);
  const key = process.env.TRELLO_API_KEY;
  const token = process.env.TRELLO_TOKEN;

  if (shortLink && key && token) {
    try {
      const card = await fetchCard(shortLink, key, token);
      return {
        criteria: extractAcceptanceCriteria(card.desc),
        source: `Trello card [${card.name}](${card.shortUrl})`,
        cardText: `# ${card.name}\n\n${card.desc}`,
      };
    } catch (err) {
      console.log(
        `::warning::Couldn't read Trello card ${shortLink}: ${err instanceof Error ? err.message : String(err)}. Falling back to the PR description.`,
      );
    }
  } else if (shortLink) {
    console.log(
      "::warning::The PR links a Trello card but TRELLO_API_KEY/TRELLO_TOKEN aren't set. Falling back to the PR description.",
    );
  }

  return {
    criteria: extractAcceptanceCriteria(prBody),
    source: "the PR description",
    cardText: null,
  };
}

function readCrapReport(dir: string): CrapReport | null {
  const path = join(dir, "crap-report.json");
  return existsSync(path)
    ? (JSON.parse(readFileSync(path, "utf8")) as CrapReport)
    : null;
}

runMain(async () => {
  const baseSha = requireEnv("BASE_SHA");
  const headSha = process.env.HEAD_SHA || "HEAD";
  const prTitle = process.env.PR_TITLE ?? "";
  const prBody = process.env.PR_BODY ?? "";
  const dir = outputDir();

  const files = changedFiles(baseSha, headSha);
  const crap = readCrapReport(dir);
  const highRisk = parseList(process.env.HIGH_RISK_PATHS);
  const risk = assessRisk(
    files,
    crap,
    highRisk.length > 0 ? highRisk : DEFAULT_HIGH_RISK_PATHS,
  );
  const ac = await loadAcceptanceCriteria(prBody);

  const principles = (
    parseList(process.env.PRINCIPLES_FILES).length > 0
      ? parseList(process.env.PRINCIPLES_FILES)
      : DEFAULT_PRINCIPLES
  ).filter((p) => existsSync(p));

  const fileTable = files
    .map(
      (f) =>
        `| \`${f.path}\` | ${f.isNew ? "new" : f.isDeleted ? "deleted" : "modified"} | +${f.added} −${f.removed} |`,
    )
    .join("\n");

  const context = `# Review context

Base: ${baseSha}
Head: ${headSha}
See the full diff with: git diff ${baseSha}...${headSha}

## Pull request

Title: ${prTitle}

<pr_description>
${prBody}
</pr_description>

## Acceptance criteria (from ${ac.source})

${
  ac.criteria.length > 0
    ? ac.criteria.map((c, i) => `${i + 1}. ${c}`).join("\n")
    : 'None found in an "Acceptance Criteria" section. Infer them from the card or PR description if it states requirements; otherwise return an empty list.'
}
${ac.cardText ? `\n<trello_card>\n${ac.cardText}\n</trello_card>\n` : ""}
## Changed files

| File | Status | Lines |
|---|---|---|
${fileTable}

## Risk (computed, not for you to change): ${risk.tier}

${risk.reasons.map((r) => `- ${r}`).join("\n")}

## Quality gate results

${crap ? renderCrapMarkdown(crap) : "CRAP gate did not run."}

## Design principles

${
  principles.length > 0
    ? `Read these files for this repo's rules and design principles:\n${principles.map((p) => `- ${p}`).join("\n")}`
    : "This repo has no principles file. Judge against widely accepted principles (single responsibility, clear layering, no hidden side effects) and say so in your notes."
}
`;

  writeFileSync(join(dir, "context.md"), context);
  writeFileSync(join(dir, "risk.json"), JSON.stringify(risk, null, 2));
  writeFileSync(join(dir, "ac-source.txt"), ac.source);
  console.log(
    `Risk ${risk.tier}; ${ac.criteria.length} acceptance criteria from ${ac.source}; ${files.length} files changed.`,
  );
});
