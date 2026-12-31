/**
 * Public listing description — AI may draft; owner edits before save.
 * Keep this high enough that existing marketplace copy doesn’t get
 * chopped the moment someone types in the edit field (HTML maxLength
 * truncates on first input when value already exceeds the cap).
 */
export const ITEM_DESCRIPTION_MAX = 4000;

export type ItemPrivateMeta = {
  /** Owner-only — never shown to other members. */
  notes?: string;
  /** Optional ownership history shown on the item page. */
  provenance?: string;
};

/** Clamp on save only — do not trim while the user is typing. */
export function clampItemDescription(value: string, max = ITEM_DESCRIPTION_MAX) {
  return value.trim().slice(0, max);
}

export function itemYearLabel(year: string | undefined | null) {
  const y = (year || "").trim();
  if (!y || y === "—" || y === "-" || /^unk/i.test(y)) return "";
  if (/^\d{4}$/.test(y)) return y;
  if (/^\d{4}s$/i.test(y)) return y;
  if (/^c\.?\s*\d{4}$/i.test(y)) return y.replace(/^c\.?\s*/i, "c. ");
  // Free-text notes sometimes land in the year field; keep those off titles.
  if (y.length > 12 || /[.!?]/.test(y) || y.split(/\s+/).length > 2) return "";
  if (!/\d{2,4}/.test(y)) return "";
  return y;
}

const YEAR_MIN = 1800;

export function yearFormFromStored(stored: string | undefined | null): {
  year: string;
  approximate: boolean;
} {
  const y = String(stored || "").trim();
  if (!y || y === "—" || y === "-") return { year: "", approximate: false };
  if (/^unk/i.test(y)) return { year: "Unknown", approximate: false };
  const circa = y.match(/^c\.?\s*(\d{4})$/i);
  if (circa) return { year: circa[1]!, approximate: true };
  if (/^\d{4}$/.test(y)) return { year: y, approximate: false };
  return { year: y, approximate: false };
}

export function parseYearInput(raw: string): {
  ok: boolean;
  year: string;
  unknown: boolean;
  error?: string;
} {
  const t = raw.trim();
  if (!t) {
    return { ok: false, year: "", unknown: false, error: "Enter a four-digit year, or choose Unknown." };
  }
  if (/^unknown$/i.test(t)) return { ok: true, year: "Unknown", unknown: true };
  if (!/^\d{4}$/.test(t)) {
    return {
      ok: false,
      year: t,
      unknown: false,
      error: "Year must be a four-digit number, or Unknown.",
    };
  }
  const n = Number(t);
  const max = new Date().getFullYear() + 1;
  if (n < YEAR_MIN || n > max) {
    return {
      ok: false,
      year: t,
      unknown: false,
      error: `Year must be between ${YEAR_MIN} and ${max}, or Unknown.`,
    };
  }
  return { ok: true, year: t, unknown: false };
}

export function storedYearValue(year: string, approximate: boolean): string {
  const parsed = parseYearInput(year);
  if (!parsed.ok) return year.trim() || "Unknown";
  if (parsed.unknown) return "Unknown";
  return approximate ? `c. ${parsed.year}` : parsed.year;
}

function isUnknownToken(value: string) {
  return /^unknown$/i.test(value.trim());
}

/** Owner notes or placeholder text stored where a model/title belongs. */
export function looksLikeItemNotes(value: string | undefined | null) {
  const t = String(value || "").trim();
  if (!t) return false;
  if (/[!?]/.test(t)) return true;
  if (t.length > 56) return true;
  if (t.split(/\s+/).length >= 8) return true;
  if (/\bmmm+\b/i.test(t)) return true;
  if (/\bnot sure\b/i.test(t)) return true;
  return false;
}

export function structuredGarageTitle(input: {
  manufacturer?: string | null;
  modelName?: string | null;
  frameBrand?: string | null;
  frameModel?: string | null;
}) {
  const manufacturer = String(input.manufacturer || input.frameBrand || "").trim();
  const frameModel = String(input.frameModel || "").trim();
  const modelName = String(input.modelName || "").trim();
  const model =
    frameModel || (looksLikeItemNotes(modelName) ? "" : modelName);
  if (manufacturer && model) {
    if (model.toLowerCase().startsWith(manufacturer.toLowerCase())) return model;
    return `${manufacturer} ${model}`;
  }
  return manufacturer || model;
}

export function resolveGarageDisplayTitle(input: {
  title?: string | null;
  manufacturer?: string | null;
  modelName?: string | null;
  frameBrand?: string | null;
  frameModel?: string | null;
}) {
  const stored = String(input.title || "").trim();
  if (stored && !looksLikeItemNotes(stored)) return stored;
  return structuredGarageTitle(input) || stored || "Item";
}

/** Dollar amounts mentioned in free text (e.g. $850, 850 dollars). */
export function dollarAmountsInText(text: string): number[] {
  const out: number[] = [];
  const re = /\$\s*([0-9]{1,3}(?:,[0-9]{3})*(?:\.[0-9]+)?|\d+(?:\.\d+)?)|\b([0-9]{2,6})\s*(?:usd|dollars?)\b/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const raw = (m[1] || m[2] || "").replace(/,/g, "");
    const n = Number(raw);
    if (Number.isFinite(n) && n > 0) out.push(Math.round(n));
  }
  return out;
}

export function askAmount(ask: string | undefined | null): number | null {
  const raw = String(ask || "").trim();
  if (!raw || raw === "—" || /^(trade|make an offer)$/i.test(raw)) return null;
  const n = Number(raw.replace(/[^0-9.]/g, ""));
  return Number.isFinite(n) && n > 0 ? Math.round(n) : null;
}

/** True when description quotes a different dollar amount than Asking. */
export function descriptionPriceMismatch(
  description: string,
  ask: string | undefined | null,
): number | null {
  const asking = askAmount(ask);
  if (asking == null) return null;
  const found = dollarAmountsInText(description).find((n) => n !== asking);
  return found ?? null;
}

/**
 * Display title without duplicating the year field.
 * Prefer structured year + clean name over "1996 … 1996".
 */
export function itemDisplayTitle(
  name: string | undefined | null,
  year?: string | null,
): string {
  let base = String(name || "")
    .split(",")[0]
    .replace(/\s+/g, " ")
    .trim();
  if (!base) return "";

  const y = itemYearLabel(year);
  if (y) {
    const yearToken = new RegExp(`(?:^|\\s)${y}(?:\\s|$)`);
    // Strip trailing "Name 1996" / "Name — 1996 …" only. Do not use an
    // optional leading separator — that matched year-at-start and wiped the
    // whole title (e.g. "1996 Klein Attitude Comp" → "").
    base = base
      .replace(new RegExp(`(?:\\s*[-–—:/]+\\s*|\\s+)${y}\\b.*$`), "")
      .replace(new RegExp(`^${y}\\b[\\s\-–—:]*`), "")
      .replace(/\s+/g, " ")
      .trim();
    // If a year still remains mid-title, leave it; otherwise prepend once.
    if (!yearToken.test(base)) {
      base = `${y} ${base}`.trim();
    }
  }

  // Collapse accidental repeated words ("Mountain Mountain").
  base = base.replace(/\b(\w+)\s+\1\b/gi, "$1");
  return base;
}

/** Compose a save title as Year Make Model. Free text belongs in the story. */
export function composeItemTitle(input: {
  title?: string;
  year?: string;
  manufacturer?: string;
  modelName?: string;
  yearApproximate?: boolean;
}): string {
  const make = String(input.manufacturer || "").trim();
  const model = String(input.modelName || "").trim();
  const storedYear = storedYearValue(
    String(input.year || "").trim() || "Unknown",
    Boolean(input.yearApproximate),
  );
  const yearLabel = itemYearLabel(storedYear);
  if (make || model) {
    const parts = [
      yearLabel,
      make && !isUnknownToken(make) ? make : "",
      model && !isUnknownToken(model) ? model : "",
    ].filter(Boolean);
    if (parts.length) return parts.join(" ");
    return "Unidentified item";
  }
  const raw = input.title?.trim() || "";
  const composed = itemDisplayTitle(raw || "Untitled garage item", input.year);
  return composed || "Untitled garage item";
}

/** Display asking price with a $ when the value is numeric without currency. */
export function formatAskPrice(ask: string | undefined | null): string {
  const raw = String(ask || "").trim();
  if (!raw || raw === "—" || /^(trade|make an offer)$/i.test(raw)) return raw || "—";
  if (/^\$/.test(raw)) return raw;
  if (/^\d/.test(raw)) {
    const n = Number(raw.replace(/[^0-9.]/g, ""));
    if (Number.isFinite(n)) {
      return `$${n.toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
    }
  }
  return raw;
}

/** Normalize price input before save — keeps Trade / offers / empty as-is. */
export function normalizeAskInput(ask: string): string {
  const raw = ask.trim();
  if (!raw) return "";
  if (/^(—|-|trade|make an offer)$/i.test(raw)) return raw;
  if (/^\$/.test(raw)) return raw;
  if (/^\d/.test(raw)) return formatAskPrice(raw);
  return raw;
}
