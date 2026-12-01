import { z } from "zod";

const CARD_URL = /https:\/\/trello\.com\/c\/([A-Za-z0-9]+)/;

/** The card's short link from the first Trello card URL in the PR body. */
export function findCardShortLink(prBody: string): string | null {
  return CARD_URL.exec(prBody)?.[1] ?? null;
}

/**
 * The "Acceptance Criteria" section of a card description written with
 * Petunia's SPEC_TEMPLATE: list items until the next heading.
 * Returns [] when there is no such section.
 */
export function extractAcceptanceCriteria(description: string): string[] {
  const lines = description.split("\n");
  const start = lines.findIndex((l) =>
    /^#{1,6}\s*acceptance criteria\s*$/i.test(l.trim()),
  );
  if (start === -1) return [];

  const criteria: string[] = [];
  for (const line of lines.slice(start + 1)) {
    const trimmed = line.trim();
    if (/^#{1,6}\s/.test(trimmed)) break;
    const item = /^(?:[-*+]|\d+[.)])\s+(?:\[[ xX]\]\s*)?(.+)$/.exec(trimmed);
    if (item) criteria.push(item[1].trim());
  }
  return criteria;
}

const cardSchema = z.object({
  name: z.string(),
  desc: z.string(),
  shortUrl: z.string(),
});

export type TrelloCard = z.infer<typeof cardSchema>;

/** Fetch a card by short link. Throws on HTTP errors or unexpected shapes. */
export async function fetchCard(
  shortLink: string,
  key: string,
  token: string,
): Promise<TrelloCard> {
  const url = new URL(`https://api.trello.com/1/cards/${shortLink}`);
  url.searchParams.set("fields", "name,desc,shortUrl");
  // Trello accepts the key and token as an OAuth header, which keeps them
  // out of URLs that might get logged
  const res = await fetch(url, {
    headers: {
      Accept: "application/json",
      Authorization: `OAuth oauth_consumer_key="${key}", oauth_token="${token}"`,
    },
  });
  if (!res.ok) {
    throw new Error(`Trello returned ${res.status} for card ${shortLink}`);
  }
  return cardSchema.parse(await res.json());
}
