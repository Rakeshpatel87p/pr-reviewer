import { describe, expect, it } from "vitest";
import {
  crapScore,
  renderCrapMarkdown,
  scoreChangedFunctions,
} from "../src/crap.js";
import { lineCoverage, parseLcov } from "../src/lcov.js";
import type { ChangedFile } from "../src/types.js";

const SOURCE = `export function simple() {
  return 1;
}

export function branchy(a: number) {
  if (a > 1) return 1;
  if (a > 2) return 2;
  if (a > 3) return 3;
  if (a > 4) return 4;
  if (a > 5) return 5;
  if (a > 6) return 6;
  if (a > 7) return 7;
  return 0;
}
`;

function changed(path: string, lines: number[]): ChangedFile {
  return {
    path,
    changedLines: lines,
    added: lines.length,
    removed: 0,
    isNew: false,
    isDeleted: false,
  };
}

describe("crapScore", () => {
  it("equals complexity when fully covered", () => {
    expect(crapScore(5, 1)).toBe(5);
  });

  it("is complexity² + complexity when untested", () => {
    expect(crapScore(5, 0)).toBe(30);
  });
});

describe("parseLcov", () => {
  it("makes absolute SF paths relative to the repo and sums duplicate records", () => {
    const report = `SF:/repo/src/a.ts\nDA:1,2\nDA:2,0\nend_of_record\nSF:src/a.ts\nDA:2,1\nend_of_record\n`;
    const hits = parseLcov(report, "/repo").get("src/a.ts");
    expect(hits).toEqual(
      new Map([
        [1, 2],
        [2, 1],
      ]),
    );
  });
});

describe("lineCoverage", () => {
  it("ignores lines the report didn't instrument", () => {
    const hits = new Map([
      [2, 1],
      [3, 0],
    ]);
    expect(lineCoverage(hits, 1, 4)).toBe(0.5);
    expect(lineCoverage(hits, 10, 12)).toBeNull();
  });
});

describe("scoreChangedFunctions", () => {
  const coverage = new Map([
    [
      "src/a.ts",
      new Map(
        Array.from({ length: 15 }, (_, i): [number, number] => [
          i + 1,
          i < 4 ? 1 : 0,
        ]),
      ),
    ],
  ]);

  it("scores only functions with a changed line, worst first", () => {
    const report = scoreChangedFunctions({
      changedFiles: [changed("src/a.ts", [2, 7])],
      coverage,
      readSource: () => SOURCE,
      threshold: 30,
    });
    expect(report.functions.map((f) => f.name)).toEqual(["branchy", "simple"]);
    const branchy = report.functions[0];
    expect(branchy.complexity).toBe(8);
    expect(branchy.coverage).toBe(0);
    expect(branchy.crap).toBe(72);
    expect(branchy.overThreshold).toBe(true);
    expect(report.functions[1]).toMatchObject({
      crap: 1,
      overThreshold: false,
    });
  });

  it("skips functions the PR didn't touch", () => {
    const report = scoreChangedFunctions({
      changedFiles: [changed("src/a.ts", [2])],
      coverage,
      readSource: () => SOURCE,
      threshold: 30,
    });
    expect(report.functions.map((f) => f.name)).toEqual(["simple"]);
  });

  it("scores files missing from the coverage report as untested and lists them", () => {
    const report = scoreChangedFunctions({
      changedFiles: [changed("src/b.ts", [7])],
      coverage,
      readSource: () => SOURCE,
      threshold: 30,
    });
    expect(report.filesWithoutCoverage).toEqual(["src/b.ts"]);
    expect(report.functions[0]).toMatchObject({ coverage: null, crap: 72 });
  });

  it("skips tests, non-source files and deleted files", () => {
    const report = scoreChangedFunctions({
      changedFiles: [
        changed("src/a.test.ts", [7]),
        changed("README.md", [1]),
        { ...changed("src/c.ts", [1]), isDeleted: true },
      ],
      coverage,
      readSource: () => SOURCE,
      threshold: 30,
    });
    expect(report.functions).toEqual([]);
  });

  it("renders a pass line when nothing is over the threshold", () => {
    const md = renderCrapMarkdown({
      threshold: 30,
      functions: [],
      filesWithoutCoverage: [],
    });
    expect(md).toContain("✅ all 0 changed functions");
  });
});
