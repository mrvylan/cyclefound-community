/**
 * Pre-Alpha site search over local-store data (ILIKE-style token match).
 * Swap the data source for Postgres tsvector / websearch_to_tsquery when
 * community questions and garage items live in Supabase.
 */
import { getCachedCommunityQuestions } from "@/lib/community/questionsRemote";
import {
  getAllItems,
  getAllQuestions,
  getMergedPerson,
  listMembers,
} from "@/lib/data/local-store";
import type { GarageItem, Person, Question } from "@/lib/data/seed";
import { itemYearLabel } from "@/lib/garage/itemFields";

function searchableQuestions(): Question[] {
  const seen = new Set<string>();
  const out: Question[] = [];
  for (const q of [...getCachedCommunityQuestions(), ...getAllQuestions()]) {
    if (seen.has(q.id)) continue;
    seen.add(q.id);
    out.push(q);
  }
  return out;
}

export type SearchHitKind = "member" | "question" | "item";

export type SearchHit = {
  kind: SearchHitKind;
  id: string;
  href: string;
  title: string;
  subtitle: string;
  score: number;
};

function tokens(query: string): string[] {
  return query
    .toLowerCase()
    .trim()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length > 0);
}

/** Case-insensitive substring match of every token (AND), similar to ILIKE %token%. */
function matches(haystack: string, toks: string[]): boolean {
  if (!toks.length) return false;
  const h = haystack.toLowerCase();
  return toks.every((t) => h.includes(t));
}

function scoreField(value: string, toks: string[], weight: number): number {
  const v = value.toLowerCase();
  let score = 0;
  for (const t of toks) {
    if (!t) continue;
    if (v === t) score += weight * 3;
    else if (v.startsWith(t)) score += weight * 2;
    else if (v.includes(t)) score += weight;
  }
  return score;
}

function memberBlob(p: Person) {
  return [
    p.name,
    p.displayName ?? "",
    p.handle,
    p.publicHandle ?? "",
    p.role,
    p.bio,
    p.loc,
    p.skills.join(" "),
    p.roleBadge ?? "",
  ].join(" ");
}

function questionBlob(q: Question) {
  return [q.title, q.excerpt, ...(q.body ?? []), q.tags.join(" "), q.asker, q.askerHandle ?? ""].join(
    " ",
  );
}

function itemBlob(item: GarageItem, owner?: Person) {
  return [
    item.name,
    item.catShort,
    item.cat,
    item.year,
    item.cond,
    item.status,
    item.ownerHandle,
    owner?.name ?? "",
  ].join(" ");
}

export function searchLocal(query: string): SearchHit[] {
  const toks = tokens(query);
  if (!toks.length) return [];

  const hits: SearchHit[] = [];

  for (const p of listMembers()) {
    if (!matches(memberBlob(p), toks)) continue;
    hits.push({
      kind: "member",
      id: p.handle,
      href: `/u/${p.handle}`,
      title: p.name,
      subtitle: [
        p.publicHandle ? `@${p.publicHandle}` : null,
        p.role,
        p.loc.split("·")[0]?.trim(),
      ]
        .filter(Boolean)
        .join(" · "),
      score:
        scoreField(p.name, toks, 5) +
        scoreField(p.handle, toks, 5) +
        scoreField(p.skills.join(" "), toks, 3) +
        scoreField(p.bio, toks, 1) +
        scoreField(p.role, toks, 2),
    });
  }

  for (const q of searchableQuestions()) {
    if (!matches(questionBlob(q), toks)) continue;
    hits.push({
      kind: "question",
      id: q.id,
      href: `/q/${q.id}`,
      title: q.title,
      subtitle: [q.tags.slice(0, 3).join(", "), q.asker, q.solved ? "Solved" : null]
        .filter(Boolean)
        .join(" · "),
      score:
        scoreField(q.title, toks, 5) +
        scoreField(q.tags.join(" "), toks, 3) +
        scoreField(q.excerpt, toks, 2) +
        scoreField((q.body ?? []).join(" "), toks, 1),
    });
  }

  for (const item of getAllItems()) {
    const owner = getMergedPerson(item.ownerHandle);
    if (!matches(itemBlob(item, owner), toks)) continue;
    hits.push({
      kind: "item",
      id: item.id,
      href: `/i/${item.id}`,
      title: item.name,
      subtitle: [itemYearLabel(item.year), item.catShort, item.status, owner?.name]
        .filter(Boolean)
        .join(" · "),
      score:
        scoreField(item.name, toks, 5) +
        scoreField(item.catShort, toks, 3) +
        scoreField(item.status, toks, 2) +
        scoreField(item.ownerHandle, toks, 2) +
        scoreField(owner?.name ?? "", toks, 2),
    });
  }

  return hits.sort((a, b) => b.score - a.score || a.title.localeCompare(b.title));
}

export function groupSearchHits(hits: SearchHit[]) {
  return {
    members: hits.filter((h) => h.kind === "member"),
    questions: hits.filter((h) => h.kind === "question"),
    items: hits.filter((h) => h.kind === "item"),
  };
}

const HINT_FALLBACK = ["Campagnolo", "seatpost", "for sale", "repair"];

const HINT_STOP = new Set([
  "a",
  "an",
  "the",
  "and",
  "or",
  "for",
  "with",
  "road",
  "bike",
  "bikes",
  "frame",
  "frameset",
  "hybrid",
  "mountain",
  "women",
  "womens",
  "men",
  "mens",
  "classic",
  "vintage",
  "used",
  "new",
  "size",
  "cm",
]);

function formatHintLabel(raw: string): string {
  const cleaned = String(raw || "")
    .trim()
    .replace(/[-_]+/g, " ")
    .replace(/\s+/g, " ");
  if (!cleaned) return "";
  const lower = cleaned.toLowerCase();
  if (lower === "for sale" || lower === "open to offers" || lower === "trade only") {
    return lower;
  }
  if (["repair", "build", "find", "fix", "value", "seatpost", "wheels"].includes(lower)) {
    return lower;
  }
  return cleaned.replace(/\b([a-z])/gi, (ch) => ch.toUpperCase());
}

/** First 1–2 brand-like words from a title (“2002 LeMond Zurich…” → “LeMond”). */
function brandishPhrase(name: string): string | null {
  const cleaned = String(name || "")
    .replace(/^(classic|vintage|used|new)\s+/i, "")
    .replace(/^\d{4}\s+/, "")
    .trim();
  const words = cleaned.split(/\s+/).filter(Boolean);
  const out: string[] = [];
  for (const word of words) {
    const key = word.toLowerCase().replace(/['’]s$/i, "").replace(/[^a-z0-9]/gi, "");
    if (!key || /^\d/.test(key) || HINT_STOP.has(key)) {
      if (out.length) break;
      continue;
    }
    out.push(word.replace(/[^a-zA-Z0-9'-]/g, ""));
    if (out.length >= 2) break;
  }
  return out.length ? out.join(" ") : null;
}

/**
 * Suggestion chips for the empty search overlay.
 * Prefers tags from the top question cards, then marketplace brands in the data.
 */
export function getSearchHintChips(limit = 5): string[] {
  const seen = new Set<string>();
  const out: string[] = [];

  function push(raw: string) {
    if (out.length >= limit) return;
    const label = formatHintLabel(raw);
    const key = label.toLowerCase();
    if (!label || key.length < 2 || seen.has(key)) return;
    // Never surface handles / member-looking tokens.
    if (key.includes("_") || key.startsWith("@")) return;
    seen.add(key);
    out.push(label);
  }

  const topQuestions = searchableQuestions().slice(0, 3);
  for (const q of topQuestions) {
    for (const tag of q.tags) push(tag);
  }
  if (out.length < limit) {
    for (const q of topQuestions) {
      const phrase = brandishPhrase(q.title);
      if (phrase) push(phrase);
    }
  }

  if (out.length < limit) {
    for (const item of getAllItems()) {
      const phrase = brandishPhrase(item.name);
      if (phrase) push(phrase);
      if (item.catShort) push(item.catShort);
      if (out.length >= limit) break;
    }
  }

  if (
    out.length < limit &&
    getAllItems().some((item) => item.status === "For sale" || item.status === "Open to offers")
  ) {
    push("for sale");
  }

  for (const fallback of HINT_FALLBACK) {
    if (out.length >= limit) break;
    push(fallback);
  }

  return out;
}
