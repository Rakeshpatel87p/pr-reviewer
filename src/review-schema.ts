import { z } from "zod";

const location = z.object({
  file: z.string(),
  line: z.number().int().positive().nullable().optional(),
});

const acceptanceCriterion = z.object({
  criterion: z.string(),
  /** met: code and a test that asserts it. unclear: code but no proving test, or ambiguous. */
  status: z.enum(["met", "unclear", "not_met"]),
  implementation: z.array(location).default([]),
  tests: z
    .array(location.extend({ name: z.string().nullable().optional() }))
    .default([]),
  note: z.string().default(""),
});

export const reviewSchema = z.object({
  summary: z.string(),
  acceptanceCriteria: z.array(acceptanceCriterion).default([]),
  readThese: z
    .array(
      z.object({
        file: z.string(),
        startLine: z.number().int().positive().nullable().optional(),
        endLine: z.number().int().positive().nullable().optional(),
        why: z.string(),
      }),
    )
    .default([]),
  skimThese: z
    .array(z.object({ file: z.string(), why: z.string() }))
    .default([]),
  behaviorChanges: z
    .array(z.object({ before: z.string(), after: z.string() }))
    .default([]),
  designConcerns: z
    .array(
      location.extend({
        principle: z.string(),
        concern: z.string(),
        severity: z.enum(["major", "minor"]),
      }),
    )
    .default([]),
  scopeCreep: z.array(z.string()).default([]),
  openQuestions: z.array(z.string()).default([]),
});

export type Review = z.infer<typeof reviewSchema>;
