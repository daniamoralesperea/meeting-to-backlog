import type { Transcript } from "@/lib/transcript/types";

export type QuoteStatus = "verified" | "close" | "not_found";

export interface QuoteCheck {
  status: QuoteStatus;
  /** Segments where the quote was actually found (may differ from what the model cited). */
  segmentIds: string[];
}

export function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/[‘’‚‛]/g, "'")
    .replace(/[“”„‟]/g, '"')
    .replace(/[–—]/g, "-")
    .replace(/[^\p{L}\p{N}'\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function tokens(text: string): string[] {
  return normalize(text).split(" ").filter(Boolean);
}

/** Splits a quote on ellipses so " … " joined fragments are checked one by one. */
function fragments(quote: string): string[] {
  return quote
    .split(/\s*(?:…|\.\.\.)\s*/)
    .map((part) => normalize(part))
    .filter((part) => part.length > 0);
}

/** Share of the quote's words that appear, in order, in the haystack. */
function orderedOverlap(quote: string, haystack: string): number {
  const q = tokens(quote);
  const h = tokens(haystack);
  if (q.length === 0) return 0;
  let hi = 0;
  let found = 0;
  for (const word of q) {
    const next = h.indexOf(word, hi);
    if (next >= 0) {
      found++;
      hi = next + 1;
    }
  }
  return found / q.length;
}

/**
 * Checks that a quote really appears in the transcript.
 * "verified": every fragment is a literal match (ignoring case and punctuation).
 * "close": at least 85% of the words appear in order in the cited segments (light paraphrase).
 * "not_found": the reviewer should not trust the citation.
 */
export function verifyQuote(quote: string, citedIds: string[], transcript: Transcript): QuoteCheck {
  const parts = fragments(quote);
  if (parts.length === 0) return { status: "not_found", segmentIds: [] };

  const segments = transcript.segments.map((s) => ({ id: s.id, text: normalize(s.text) }));
  const cited = segments.filter((s) => citedIds.includes(s.id));

  const locate = (pool: typeof segments) => {
    const ids: string[] = [];
    for (const part of parts) {
      const hit = pool.find((s) => s.text.includes(part));
      if (!hit) return null;
      if (!ids.includes(hit.id)) ids.push(hit.id);
    }
    return ids;
  };

  const inCited = locate(cited);
  if (inCited) return { status: "verified", segmentIds: inCited };

  const anywhere = locate(segments);
  if (anywhere) return { status: "verified", segmentIds: anywhere };

  const citedText = cited.map((s) => s.text).join(" ");
  if (cited.length > 0 && orderedOverlap(quote, citedText) >= 0.85) {
    return { status: "close", segmentIds: cited.map((s) => s.id) };
  }

  // Best single segment anywhere, for a light paraphrase cited against the wrong segment.
  let best = { id: "", score: 0 };
  for (const s of segments) {
    const score = orderedOverlap(quote, s.text);
    if (score > best.score) best = { id: s.id, score };
  }
  if (best.score >= 0.85) return { status: "close", segmentIds: [best.id] };

  return { status: "not_found", segmentIds: citedIds.filter((id) => segments.some((s) => s.id === id)) };
}
