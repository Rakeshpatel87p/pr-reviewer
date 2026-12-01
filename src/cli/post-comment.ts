/**
 * Creates or updates the single review-guide comment on the PR.
 *
 * Env: GITHUB_TOKEN, REPO (owner/name), PR_NUMBER, OUTPUT_DIR,
 * GITHUB_API_URL (set by Actions).
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import { COMMENT_MARKER } from "../render.js";
import { outputDir, requireEnv, runMain } from "./shared.js";

const commentsSchema = z.array(
  z.object({ id: z.number(), body: z.string().nullable().optional() }),
);

runMain(async () => {
  const token = requireEnv("GITHUB_TOKEN");
  const repo = requireEnv("REPO");
  const pr = requireEnv("PR_NUMBER");
  const api = process.env.GITHUB_API_URL || "https://api.github.com";
  const body = readFileSync(join(outputDir(), "comment.md"), "utf8");

  const headers = {
    Accept: "application/vnd.github+json",
    Authorization: `Bearer ${token}`,
    "X-GitHub-Api-Version": "2022-11-28",
  };

  let existing: number | null = null;
  for (let page = 1; existing === null && page <= 10; page += 1) {
    const res = await fetch(
      `${api}/repos/${repo}/issues/${pr}/comments?per_page=100&page=${page}`,
      { headers },
    );
    if (!res.ok) throw new Error(`Listing comments failed: ${res.status}`);
    const comments = commentsSchema.parse(await res.json());
    existing =
      comments.find((c) => c.body?.includes(COMMENT_MARKER))?.id ?? null;
    if (comments.length < 100) break;
  }

  const res = await fetch(
    existing === null
      ? `${api}/repos/${repo}/issues/${pr}/comments`
      : `${api}/repos/${repo}/issues/comments/${existing}`,
    {
      method: existing === null ? "POST" : "PATCH",
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify({ body }),
    },
  );
  if (!res.ok) {
    throw new Error(
      `${existing === null ? "Creating" : "Updating"} the comment failed: ${res.status} ${await res.text()}`,
    );
  }
  console.log(
    existing === null
      ? "Posted the review guide."
      : `Updated review guide comment ${existing}.`,
  );
});
