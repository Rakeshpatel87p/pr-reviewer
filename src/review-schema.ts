import { z } from "zod";

const location = z.object({
  file: z.string(),
  line: z.number().int().positive().nullable().optional(),
});

/** Where an acceptance criterion lives in the PR. A map, not a verdict. */
const acceptanceCriterion = z.object({
  criterion: z.string(),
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
  openQuestions: z.array(z.string()).default([]),
});

export type Review = z.infer<typeof reviewSchema>;
