/**
 * Shared public name / avatar helpers for Community members.
 * Display name is the primary label; handle is the unique address.
 */

/** Must match community_settings.founding_member_cap (DB). */
export const FOUNDING_MEMBER_CAP = 50;

/** Accessible palette — white text ≥4.5:1 on each. */
export const MEMBER_AVATAR_COLORS = [
  "#527D31", // accent green
  "#1E40AF", // blue
  "#7C2D12", // brown
  "#0F766E", // teal
  "#6B21A8", // purple
  "#9A3412", // rust
  "#1F2937", // ink-ish
  "#115E59", // deep teal
] as const;

export type MemberNameInput = {
  handle?: string | null;
  displayName?: string | null;
  /** @deprecated local-store Person.name — may be @handle or a display name */
  name?: string | null;
  location?: string | null;
  loc?: string | null;
};

export const DISPLAY_NAME_HELPER =
  "How your name appears to other members. Use your name or a nickname.";

/** Prefill from OAuth full name → "Dylan S." */
export function formatDisplayNamePrefill(fullName: string): string {
  const parts = String(fullName || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!parts.length) return "";
  if (parts.length === 1) return parts[0]!.slice(0, 40);
  const first = parts[0]!;
  const lastInitial = parts[parts.length - 1]![0]!;
  return `${first} ${lastInitial.toUpperCase()}.`.slice(0, 40);
}

/**
 * Validate a required display name.
 * Returns the trimmed string, or throws.
 */
export function validateDisplayName(raw: string): string {
  const value = String(raw || "").trim().replace(/\s+/g, " ");
  if (!value) {
    throw new Error("Display name is required.");
  }
  if (value.length > 40) {
    throw new Error("Display name must be 1–40 characters.");
  }
  if (value.includes("@")) {
    throw new Error("Display name can’t include @.");
  }
  if (/https?:\/\/|www\./i.test(value)) {
    throw new Error("Display name can’t include a URL.");
  }
  return value;
}

export function cleanHandle(handle?: string | null): string {
  return String(handle || "")
    .trim()
    .replace(/^@/, "")
    .toLowerCase();
}

function cleanDisplayName(
  displayName?: string | null,
  handle?: string | null,
): string {
  const raw = String(displayName || "").trim();
  if (!raw) return "";
  // Ignore values that are just the handle (legacy mirror).
  const h = cleanHandle(handle);
  if (h && raw.replace(/^@/, "").toLowerCase() === h) return "";
  try {
    return validateDisplayName(raw);
  } catch {
    return "";
  }
}

function fallbackNameFromHandle(handle: string): string {
  if (!handle) return "";
  return handle.charAt(0).toUpperCase() + handle.slice(1);
}

/** Join present values with " · ", omitting blanks and stray separators. */
export function joinMemberBits(
  ...parts: Array<string | null | undefined | false>
): string {
  return parts
    .map((part) => String(part || "").trim())
    .filter(Boolean)
    .join(" · ");
}

/** Username as a secondary address: "@dylan_s". */
export function getMemberHandle(handle?: string | null): string {
  const h = cleanHandle(handle);
  return h ? `@${h}` : "";
}

/**
 * Primary label: trimmed display name if set, otherwise the username
 * without "@" and with the first letter capitalized (sean → Sean).
 */
export function getMemberName(input: MemberNameInput): string {
  const handle = cleanHandle(input.handle);
  const display = cleanDisplayName(input.displayName, handle);
  if (display) return display;
  // Legacy Person.name that isn't @handle
  const legacy = String(input.name || "").trim();
  if (legacy && !legacy.startsWith("@")) {
    const asDisplay = cleanDisplayName(legacy, handle);
    if (asDisplay) return asDisplay;
  }
  return fallbackNameFromHandle(handle);
}

/**
 * Secondary line under the primary name.
 * Always "@handle · Location" when those values exist.
 */
export function getMemberSecondary(input: MemberNameInput): string {
  const handle = cleanHandle(input.handle);
  const loc =
    String(input.location || input.loc || "")
      .trim()
      .split("·")[0]
      ?.trim() || "";
  return joinMemberBits(getMemberHandle(handle), loc);
}

/** Garage card secondary: "San Jose, CA · 2 bikes · 1 part". */
export function garageCardSecondary(opts: {
  location?: string | null;
  bikeCount: number;
  partCount: number;
}): string {
  const bikes =
    opts.bikeCount > 0
      ? `${opts.bikeCount} ${opts.bikeCount === 1 ? "bike" : "bikes"}`
      : "";
  const parts =
    opts.partCount > 0
      ? `${opts.partCount} ${opts.partCount === 1 ? "part" : "parts"}`
      : "";
  return joinMemberBits(opts.location, bikes, parts);
}

/** Featured garage secondary: "San Jose, CA · 2 bikes". */
export function featuredGarageSecondary(opts: {
  location?: string | null;
  bikeCount: number;
}): string {
  const bikes = `${opts.bikeCount} ${opts.bikeCount === 1 ? "bike" : "bikes"}`;
  return joinMemberBits(opts.location, bikes);
}

/** Garage page H1 secondary: "@dylan_s · San Jose, CA · Member since 2026". */
export function garagePageSecondary(input: MemberNameInput & {
  memberSince?: string | null;
}): string {
  const handle = cleanHandle(input.handle);
  const loc =
    String(input.location || input.loc || "")
      .trim()
      .split("·")[0]
      ?.trim() || "";
  const since = String(input.memberSince || "").trim();
  return joinMemberBits(
    getMemberHandle(handle),
    loc,
    since ? `Member since ${since}` : "",
  );
}

/** Market listing secondary: "@dylan_s · San Jose, CA · 3 reviews". */
export function marketListingSecondary(input: MemberNameInput & {
  reviews?: number | null;
}): string {
  const reviews = Number(input.reviews || 0);
  const reviewLabel =
    reviews > 0 ? `${reviews} ${reviews === 1 ? "review" : "reviews"}` : "";
  return joinMemberBits(getMemberSecondary(input), reviewLabel);
}

export function garageShareTitle(member: MemberNameInput): string {
  const name = getMemberName(member) || "Garage";
  return `${name} · Garage | Cycle Found`;
}

export function garageViewLabel(member: MemberNameInput): string {
  const name = getMemberName(member) || "member";
  return `View garage: ${name}`;
}

/**
 * Username field status. A member's saved handle is never "Available".
 */
export function usernameStatusMessage(input: {
  handle: string;
  currentHandle?: string | null;
  checking?: boolean;
  available?: boolean;
  error?: string | null;
}): string {
  const handle = cleanHandle(input.handle);
  const current = cleanHandle(input.currentHandle);
  if (!handle) return "3–20 characters · letters, numbers, underscore";
  if (current && handle === current) {
    return `Your current username · cyclefound.com/@${handle}`;
  }
  if (input.checking) return "Checking…";
  if (input.available) return `✓ Available · cyclefound.com/@${handle}`;
  const error = String(input.error || "").trim();
  if (!error) return "";
  if (error.startsWith("Taken") || error.startsWith("✗")) {
    return error.startsWith("✗") ? error : `✗ ${error}`;
  }
  return `✗ ${error}`;
}

/** Initials from display name (first two words) or handle (first two chars). */
export function initialsFromMember(input: {
  displayName?: string | null;
  handle?: string | null;
  name?: string | null;
}): string {
  const handle = cleanHandle(input.handle);
  const display = cleanDisplayName(
    input.displayName || (input.name?.startsWith("@") ? "" : input.name),
    handle,
  );
  if (display) {
    const parts = display.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return `${parts[0]![0]!}${parts[1]![0]!}`.toUpperCase();
    }
    return display.slice(0, 2).toUpperCase();
  }
  if (handle.length >= 2) return handle.slice(0, 2).toUpperCase();
  if (handle.length === 1) return `${handle}${handle}`.toUpperCase();
  return "CF";
}

/** Deterministic avatar background from user id. */
export function avatarColorForId(id: string): string {
  const key = String(id || "").trim() || "cyclefound";
  let hash = 0;
  for (let i = 0; i < key.length; i++) {
    hash = (hash + key.charCodeAt(i) * 17) % 997;
  }
  return MEMBER_AVATAR_COLORS[hash % MEMBER_AVATAR_COLORS.length]!;
}

export function foundingSpotsLeft(assignedFoundingCount: number): number {
  return Math.max(0, FOUNDING_MEMBER_CAP - Math.max(0, assignedFoundingCount));
}
