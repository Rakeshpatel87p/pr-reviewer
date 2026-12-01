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

export type RiskTier = "low" | "medium" | "high";

export interface RiskAssessment {
  tier: RiskTier;
  reasons: string[];
}
