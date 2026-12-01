/** One file in the PR's diff. */
export interface ChangedFile {
  path: string;
  /** Line numbers (1-based, in the new file) that the PR added or changed. */
  changedLines: number[];
  added: number;
  removed: number;
  isNew: boolean;
  isDeleted: boolean;
}

/** A function found in a source file. */
export interface FunctionInfo {
  name: string;
  startLine: number;
  endLine: number;
  /** McCabe cyclomatic complexity: 1 + decision points. */
  complexity: number;
}

/** Hits per line, from an lcov report. Missing line = not instrumented. */
export type LineHits = Map<number, number>;

export interface FunctionScore extends FunctionInfo {
  file: string;
  /** 0..1, or null when the coverage report has no lines in this function. */
  coverage: number | null;
  crap: number;
  overThreshold: boolean;
}

export interface CrapReport {
  threshold: number;
  functions: FunctionScore[];
  /** Changed source files the coverage report knew nothing about. */
  filesWithoutCoverage: string[];
}

export type RiskTier = "low" | "medium" | "high";

export interface RiskAssessment {
  tier: RiskTier;
  reasons: string[];
}
