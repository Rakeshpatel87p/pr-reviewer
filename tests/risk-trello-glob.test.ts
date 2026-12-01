import { describe, expect, it } from "vitest";
import { globToRegExp, matchesAny, parseList } from "../src/glob.js";
import { assessRisk } from "../src/risk.js";
import { extractAcceptanceCriteria, findCardShortLink } from "../src/trello.js";
import type { ChangedFile } from "../src/types.js";

function file(path: string, added = 1, removed = 0): ChangedFile {
  return {
    path,
    changedLines: [],
    added,
    removed,
    isNew: false,
    isDeleted: false,
  };
}

describe("globToRegExp", () => {
  it("matches ** across directories, including none", () => {
    expect(globToRegExp("**/migrations/**").test("db/migrations/001.sql")).toBe(
      true,
    );
    expect(globToRegExp("**/*.test.*").test("a.test.ts")).toBe(true);
    expect(globToRegExp("src/*.ts").test("src/x/y.ts")).toBe(false);
  });

  it("escapes regex characters such as Next.js route-group parentheses", () => {
    expect(matchesAny("app/(site)/page.tsx", ["app/(site)/*.tsx"])).toBe(true);
  });

  it("parses comma and newline lists", () => {
    expect(parseList(" a, b\nc ,, ")).toEqual(["a", "b", "c"]);
  });
});

describe("assessRisk", () => {
  it("is low for a small change to ordinary files", () => {
    expect(assessRisk([file("src/a.ts", 20, 5)], null).tier).toBe("low");
  });

  it("is high when a risky path is touched", () => {
    const risk = assessRisk([file("db/migrations/002_add.sql")], null);
    expect(risk.tier).toBe("high");
    expect(risk.reasons[0]).toContain("db/migrations/002_add.sql");
  });

  it("is high when a changed function fails the CRAP gate", () => {
    const risk = assessRisk([file("src/a.ts")], {
      threshold: 30,
      filesWithoutCoverage: [],
      functions: [
        {
          file: "src/a.ts",
          name: "f",
          startLine: 1,
          endLine: 9,
          complexity: 8,
          coverage: 0,
          crap: 72,
          overThreshold: true,
        },
      ],
    });
    expect(risk.tier).toBe("high");
  });

  it("is medium for dependency changes, without counting lockfile lines as size", () => {
    const risk = assessRisk(
      [file("package.json", 1, 1), file("yarn.lock", 900, 400)],
      null,
    );
    expect(risk.tier).toBe("medium");
    expect(risk.reasons.join(" ")).toContain("dependencies");
  });

  it("is high for a large diff", () => {
    expect(assessRisk([file("src/a.ts", 300, 200)], null).tier).toBe("high");
  });
});

describe("findCardShortLink", () => {
  it("finds the card in Petunia's PR body", () => {
    const body = `## Trello Card\n\n[Add health](https://trello.com/c/AbC123xy/42-add-health)`;
    expect(findCardShortLink(body)).toBe("AbC123xy");
  });

  it("returns null without a card link", () => {
    expect(findCardShortLink("no card here")).toBeNull();
  });
});

describe("extractAcceptanceCriteria", () => {
  it("reads checklist items until the next heading", () => {
    const desc = `## Goal\nDo it\n\n## Acceptance Criteria\n\n- [ ] \`GET /health\` returns 200\n- [x] Response includes status\n* Existing tests pass\n1. Numbered works too\n\n## Examples\n- not a criterion`;
    expect(extractAcceptanceCriteria(desc)).toEqual([
      "`GET /health` returns 200",
      "Response includes status",
      "Existing tests pass",
      "Numbered works too",
    ]);
  });

  it("returns [] when there is no section", () => {
    expect(extractAcceptanceCriteria("## Goal\nstuff")).toEqual([]);
  });
});
