import type { SupabaseClient } from "@supabase/supabase-js";
import {
  isDemoProfile,
  loadDemoProfileIds,
  loadProfileVisibility,
  serviceClient,
  viewerCanSeeDemo,
} from "@/lib/community/demoVisibility";
import { communityHandleFromProfile } from "@/lib/community/handles";
import { isHiddenMember } from "@/lib/community/hidden-members";
import {
  avatarColorForId,
  getMemberName,
  initialsFromMember,
} from "@/lib/community/memberDisplay";
import { roleBadgeForMember } from "@/lib/community/founding-members";
import {
  mapAnswerRow,
  mapQuestionRow,
  type AnswerRow,
  type QuestionRow,
} from "@/lib/community/questionsRemote";
import { isItemCategory, normalizeItemCategory } from "@/lib/data/categories";
import type { Answer, GarageItem, Person, Question } from "@/lib/data/seed";
import { inferDiscipline, normalizeDiscipline } from "@/lib/garage/disciplines";
import {
  formatUsdFromCents,
  mapGarageBikeRow,
  readCfPayload,
  type RemoteGarageItem,
} from "@/lib/garage/garageMap";
import { itemDisplayTitle, itemYearLabel, resolveGarageDisplayTitle } from "@/lib/garage/itemFields";
import { isBikeItem } from "@/lib/garage/item-types";

const GARAGE_BUCKET = "garage-photos";
const LISTING_BUCKET = "listing-photos";
const SIGNED_TTL = 60 * 60 * 6;

export type PublicGarageSummary = {
  key: string;
  person: Person;
  name: string;
  photos: string[];
  items: GarageItem[];
  bikeCount: number;
  location: string;
};

export type PublicQuestionThread = {
  question: Question;
  answers: Answer[];
};

type LoaderOpts = {
  /** Sitemap and other public indexes always hide demo content. */
  publicOnly?: boolean;
};

function locOf(city?: string | null, state?: string | null) {
  return [city, state]
    .map((s) => String(s || "").trim())
    .filter(Boolean)
    .join(", ");
}

async function includeDemo(opts?: LoaderOpts) {
  if (opts?.publicOnly) return false;
  return viewerCanSeeDemo();
}

export function personFromProfileRow(row: {
  id: string;
  handle?: string | null;
  display_name?: string | null;
  bio?: string | null;
  avatar_url?: string | null;
  city?: string | null;
  state?: string | null;
  created_at?: string | null;
  is_founding_member?: boolean | null;
  member_number?: number | null;
  is_test_account?: boolean | null;
  is_demo?: boolean | null;
  is_bot?: boolean | null;
}): Person {
  const handle =
    String(row.handle || "")
      .trim()
      .toLowerCase() ||
    communityHandleFromProfile(row.id, String(row.display_name || "member"));
  const displayName = String(row.display_name || "").trim() || undefined;
  const name = getMemberName({ displayName, handle });
  const year = row.created_at
    ? String(new Date(row.created_at).getFullYear())
    : "2026";
  const badge = roleBadgeForMember({
    userId: row.id,
    handle,
    isFoundingMember: row.is_founding_member,
  });
  return {
    handle,
    name,
    displayName,
    init: initialsFromMember({ displayName, handle }),
    bg: avatarColorForId(row.id),
    role: badge,
    loc: locOf(row.city, row.state),
    level: "RIDER",
    rating: "New",
    reviews: 0,
    spokes: "0",
    spokesNum: 0,
    accepted: 0,
    items: 0,
    reply: "—",
    bio: String(row.bio || "").trim(),
    skills: [],
    consult: "",
    verified: false,
    roleBadge: badge || undefined,
    memberSince: year,
    avatarUrl: row.avatar_url || undefined,
    publicHandle: handle,
    userId: row.id,
    memberNumber: row.member_number ?? null,
    isFoundingMember: Boolean(row.is_founding_member),
    isTestAccount: Boolean(row.is_test_account),
    isDemo: Boolean(row.is_demo || row.is_bot || row.is_test_account),
  };
}

async function loadProfilesByIds(
  admin: SupabaseClient,
  ids: string[],
): Promise<Map<string, Person>> {
  const map = new Map<string, Person>();
  const unique = [...new Set(ids.filter(Boolean))];
  if (!unique.length) return map;
  const { data } = await admin
    .from("profiles")
    .select(
      "id, handle, display_name, bio, avatar_url, city, state, created_at, is_founding_member, member_number, is_test_account, is_bot, is_demo",
    )
    .in("id", unique);
  for (const row of data || []) {
    const person = personFromProfileRow(row as Parameters<typeof personFromProfileRow>[0]);
    map.set(String((row as { id: string }).id), person);
  }
  return map;
}

async function signPaths(
  admin: SupabaseClient,
  bucket: string,
  paths: string[],
): Promise<Map<string, string>> {
  const signed = new Map<string, string>();
  if (!paths.length) return signed;
  const { data } = await admin.storage.from(bucket).createSignedUrls(paths, SIGNED_TTL);
  for (let i = 0; i < paths.length; i += 1) {
    const url = data?.[i]?.signedUrl || "";
    if (url) signed.set(paths[i]!, url);
  }
  return signed;
}

export async function loadPublicQuestionThread(
  id: string,
  opts?: LoaderOpts,
): Promise<PublicQuestionThread | null> {
  const admin = serviceClient();
  if (!admin) return null;

  const { data: q } = await admin
    .from("community_questions")
    .select(
      "id, asker_id, title, body, tags, linked_item_id, votes, solved, accepted_answer_id, created_at",
    )
    .eq("id", id)
    .maybeSingle();
  if (!q) return null;

  const showDemo = await includeDemo(opts);
  const askerFlags = await loadProfileVisibility(admin, [(q as QuestionRow).asker_id]);
  if (!showDemo && isDemoProfile(askerFlags.get((q as QuestionRow).asker_id))) {
    return null;
  }

  const { data: askerProfile } = await admin
    .from("profiles")
    .select("handle, display_name")
    .eq("id", (q as QuestionRow).asker_id)
    .maybeSingle();

  const { data: answers } = await admin
    .from("community_answers")
    .select("id, question_id, author_id, body, votes, accepted, created_at")
    .eq("question_id", id)
    .order("created_at", { ascending: true });

  const demoIds = showDemo ? new Set<string>() : await loadDemoProfileIds(admin);
  const baseAnswers = ((answers || []) as AnswerRow[]).filter(
    (a) => showDemo || !demoIds.has(a.author_id),
  );
  const authorIds = [...new Set(baseAnswers.map((a) => a.author_id))];
  const authors = new Map<
    string,
    { handle?: string | null; display_name?: string | null }
  >();
  if (authorIds.length) {
    const { data: profiles } = await admin
      .from("profiles")
      .select("id, handle, display_name")
      .in("id", authorIds);
    for (const p of profiles || []) {
      authors.set(String((p as { id: string }).id), p as {
        handle?: string | null;
        display_name?: string | null;
      });
    }
  }

  const answerRows: AnswerRow[] = baseAnswers.map((a) => ({
    ...a,
    profiles: authors.get(a.author_id) || null,
  }));
  const accepted = answerRows.find((a) => a.accepted);
  const question = mapQuestionRow(
    {
      ...(q as QuestionRow),
      profiles: askerProfile || null,
    },
    answerRows.length,
    accepted
      ? String(accepted.profiles?.display_name || "").trim() ||
          (accepted.profiles?.handle ? `@${accepted.profiles.handle}` : "")
      : "",
    accepted?.profiles?.handle || "",
  );

  return {
    question,
    answers: answerRows.map(mapAnswerRow),
  };
}

export async function loadPublicQuestions(opts?: LoaderOpts): Promise<Question[]> {
  const admin = serviceClient();
  if (!admin) return [];

  const { data } = await admin
    .from("community_questions")
    .select(
      "id, asker_id, title, body, tags, linked_item_id, votes, solved, accepted_answer_id, created_at",
    )
    .order("created_at", { ascending: false })
    .limit(100);
  if (!data?.length) return [];

  const showDemo = await includeDemo(opts);
  const demoIds = showDemo ? new Set<string>() : await loadDemoProfileIds(admin);
  const baseRows = (data as QuestionRow[]).filter(
    (r) => showDemo || !demoIds.has(r.asker_id),
  );
  const askerIds = [...new Set(baseRows.map((r) => r.asker_id))];
  const profileById = new Map<
    string,
    { handle?: string | null; display_name?: string | null }
  >();
  if (askerIds.length) {
    const { data: profiles } = await admin
      .from("profiles")
      .select("id, handle, display_name")
      .in("id", askerIds);
    for (const p of profiles || []) {
      profileById.set(String((p as { id: string }).id), p as {
        handle?: string | null;
        display_name?: string | null;
      });
    }
  }

  const rows: QuestionRow[] = baseRows.map((r) => ({
    ...r,
    profiles: profileById.get(r.asker_id) || null,
  }));
  const ids = rows.map((r) => r.id);
  const counts = new Map<string, number>();
  if (ids.length) {
    const { data: answers } = await admin
      .from("community_answers")
      .select("question_id, author_id")
      .in("question_id", ids);
    for (const a of answers || []) {
      const authorId = String((a as { author_id: string }).author_id);
      if (!showDemo && demoIds.has(authorId)) continue;
      const qid = String((a as { question_id: string }).question_id);
      counts.set(qid, (counts.get(qid) || 0) + 1);
    }
  }

  return rows.map((r) => mapQuestionRow(r, counts.get(r.id) || 0));
}

export async function loadPublicGarageItems(
  opts?: LoaderOpts & { ownerId?: string; id?: string },
): Promise<RemoteGarageItem[]> {
  const admin = serviceClient();
  if (!admin) return [];

  let query = admin.from("garage_bikes").select("*").order("updated_at", {
    ascending: false,
  });
  if (opts?.id) query = query.eq("id", opts.id);
  if (opts?.ownerId) query = query.eq("owner_id", opts.ownerId);
  query = query.limit(opts?.id ? 1 : 500);

  const { data: rows } = await query;
  const showDemo = await includeDemo(opts);
  const demoIds = showDemo ? new Set<string>() : await loadDemoProfileIds(admin);

  const bikes = (rows || []).filter((row) => {
    const cf = readCfPayload(row as Record<string, unknown>);
    if (!cf) return false;
    if (cf.archived) return false;
    if (row.archived === true) return false;
    if (row.is_public === false) return false;
    if (!showDemo && demoIds.has(String(row.owner_id))) return false;
    return true;
  });

  const ids = bikes.map((r) => String(r.id));
  const photosByBike = new Map<string, string[]>();
  if (ids.length) {
    const { data: photoRows } = await admin
      .from("garage_bike_photos")
      .select("bike_id, storage_path, is_cover, sort_order")
      .in("bike_id", ids)
      .order("is_cover", { ascending: false })
      .order("sort_order", { ascending: true });

    const paths: { bikeId: string; path: string }[] = [];
    for (const row of photoRows || []) {
      const path = String(row.storage_path || "");
      if (!path) continue;
      paths.push({ bikeId: String(row.bike_id), path });
    }
    const signed = await signPaths(
      admin,
      GARAGE_BUCKET,
      paths.map((p) => p.path),
    );
    for (const entry of paths) {
      const url = signed.get(entry.path);
      if (!url) continue;
      const list = photosByBike.get(entry.bikeId) || [];
      list.push(url);
      photosByBike.set(entry.bikeId, list);
    }
  }

  const owners = await loadProfilesByIds(
    admin,
    bikes.map((b) => String(b.owner_id)),
  );

  return bikes.map((row) => {
    const owner = String(row.owner_id);
    const person = owners.get(owner);
    const handle =
      person?.handle || communityHandleFromProfile(owner, "Member");
    const photoUrls = photosByBike.get(String(row.id)) || [];
    const mapped = mapGarageBikeRow(row as Record<string, unknown>, handle, photoUrls);
    const publicItem = { ...mapped };
    delete publicItem.notes;
    return publicItem;
  });
}

function mapListingRow(
  row: Record<string, unknown>,
  ownerHandle: string,
  photoUrls: string[],
): GarageItem {
  const year = String(row.approximate_year || "—");
  const yearLabel = itemYearLabel(year);
  const rawTitle = resolveGarageDisplayTitle({
    title: String(row.title || "").trim(),
    manufacturer: row.manufacturer_name ? String(row.manufacturer_name) : undefined,
    modelName: row.model_name ? String(row.model_name) : undefined,
  });
  const title = yearLabel
    ? rawTitle
        .replace(new RegExp(`\\b${yearLabel}\\b`, "g"), "")
        .replace(/\s+/g, " ")
        .replace(/^[-–—:/]+|[-–—:/]+$/g, "")
        .trim() || rawTitle
    : rawTitle;
  const ask = formatUsdFromCents(
    row.asking_price_cents == null ? null : Number(row.asking_price_cents),
  );
  const catLabel = String(row.category_name || "").trim();
  const asDiscipline = normalizeDiscipline(catLabel);
  const catShort = isItemCategory(catLabel)
    ? catLabel
    : asDiscipline
      ? "Complete bikes"
      : normalizeItemCategory(catLabel || "Complete bikes");
  const item: GarageItem = {
    id: String(row.id),
    ownerHandle,
    catShort,
    cat: catShort,
    year,
    size: row.frame_size_label ? String(row.frame_size_label) : undefined,
    discipline: asDiscipline || undefined,
    name: title,
    manufacturer: row.manufacturer_name ? String(row.manufacturer_name) : undefined,
    modelName: row.model_name ? String(row.model_name) : undefined,
    yearApproximate: /^c\.?\s*\d{4}$/i.test(year),
    cond: String(row.condition || "—"),
    mkt: ask,
    ask,
    status: "For sale",
    links: "Marketplace",
    trend: "Flat",
    photo: photoUrls[0],
    description:
      String(row.description || "").trim() || "Listed on Cycle Found Market.",
  };
  if (!item.discipline) {
    const inferred = inferDiscipline(item);
    if (inferred !== "Other") item.discipline = inferred;
  }
  return item;
}

export async function loadPublicListings(
  opts?: LoaderOpts & { id?: string },
): Promise<Array<GarageItem & { photoUrls: string[]; sellerId: string }>> {
  const admin = serviceClient();
  if (!admin) return [];

  let query = admin
    .from("bike_listings")
    .select(
      "id, seller_id, title, description, status, condition, asking_price_cents, manufacturer_name, model_name, category_name, approximate_year, frame_size_label, city, state, published_at",
    )
    .eq("status", "active")
    .order("published_at", { ascending: false })
    .limit(opts?.id ? 1 : 200);
  if (opts?.id) query = query.eq("id", opts.id);

  const { data: rows } = await query;
  const showDemo = await includeDemo(opts);
  const demoIds = showDemo ? new Set<string>() : await loadDemoProfileIds(admin);
  const listings = (rows || []).filter(
    (row) => showDemo || !demoIds.has(String(row.seller_id)),
  );
  const ids = listings.map((r) => String(r.id));
  const photosByListing = new Map<string, string[]>();
  if (ids.length) {
    const { data: photoRows } = await admin
      .from("listing_photos")
      .select("listing_id, storage_path, is_cover, sort_order")
      .in("listing_id", ids)
      .order("is_cover", { ascending: false })
      .order("sort_order", { ascending: true });
    const paths: { listingId: string; path: string }[] = [];
    for (const row of photoRows || []) {
      const path = String(row.storage_path || "");
      if (!path) continue;
      paths.push({ listingId: String(row.listing_id), path });
    }
    const signed = await signPaths(
      admin,
      LISTING_BUCKET,
      paths.map((p) => p.path),
    );
    for (const entry of paths) {
      const url = signed.get(entry.path);
      if (!url) continue;
      const list = photosByListing.get(entry.listingId) || [];
      list.push(url);
      photosByListing.set(entry.listingId, list);
    }
  }

  const owners = await loadProfilesByIds(
    admin,
    listings.map((r) => String(r.seller_id)),
  );

  return listings.map((row) => {
    const sellerId = String(row.seller_id);
    const handle =
      owners.get(sellerId)?.handle || communityHandleFromProfile(sellerId, "Member");
    const photoUrls = photosByListing.get(String(row.id)) || [];
    return {
      ...mapListingRow(row as Record<string, unknown>, handle, photoUrls),
      photoUrls,
      sellerId,
    };
  });
}

export async function loadPublicItem(
  id: string,
  opts?: LoaderOpts,
): Promise<{ item: GarageItem & { photoUrls?: string[] }; owner: Person } | null> {
  const garage = await loadPublicGarageItems({ ...opts, id });
  if (garage[0]) {
    const admin = serviceClient();
    if (!admin) return null;
    const owners = await loadProfilesByIds(admin, [garage[0].ownerId]);
    const owner = owners.get(garage[0].ownerId);
    if (!owner) return null;
    return { item: garage[0], owner };
  }

  const listings = await loadPublicListings({ ...opts, id });
  if (!listings[0]) return null;
  const admin = serviceClient();
  if (!admin) return null;
  const owners = await loadProfilesByIds(admin, [listings[0].sellerId]);
  const owner = owners.get(listings[0].sellerId);
  if (!owner) return null;
  return { item: listings[0], owner };
}

export async function loadPublicProfile(
  handle: string,
  opts?: LoaderOpts,
): Promise<Person | null> {
  const admin = serviceClient();
  if (!admin) return null;
  const normalized = handle.trim().toLowerCase();
  const { data } = await admin
    .from("profiles")
    .select(
      "id, handle, display_name, bio, avatar_url, city, state, created_at, is_founding_member, member_number, is_test_account, is_bot, is_demo",
    )
    .ilike("handle", normalized)
    .maybeSingle();
  if (!data) return null;
  const showDemo = await includeDemo(opts);
  if (!showDemo && isDemoProfile(data)) return null;
  if (
    isHiddenMember({
      handle: data.handle,
      name: data.display_name,
      userId: data.id,
      isTestAccount: data.is_test_account,
    }) &&
    !showDemo
  ) {
    return null;
  }
  return personFromProfileRow(data);
}

export async function loadPublicProfiles(opts?: LoaderOpts): Promise<Person[]> {
  const admin = serviceClient();
  if (!admin) return [];
  const { data } = await admin
    .from("profiles")
    .select(
      "id, handle, display_name, bio, avatar_url, city, state, created_at, is_founding_member, member_number, is_test_account, is_bot, is_demo",
    )
    .not("handle", "is", null)
    .order("created_at", { ascending: false })
    .limit(500);
  const showDemo = await includeDemo(opts);
  return (data || [])
    .filter((row) => {
      const handle = String(row.handle || "").trim();
      if (!handle || !row.id) return false;
      if (!showDemo && isDemoProfile(row)) return false;
      if (
        !showDemo &&
        isHiddenMember({
          handle: row.handle,
          name: row.display_name,
          userId: row.id,
          isTestAccount: row.is_test_account,
        })
      ) {
        return false;
      }
      return true;
    })
    .map((row) => personFromProfileRow(row));
}

function garageCoverPhotos(items: GarageItem[]): string[] {
  const withPhoto = items.filter((item) => {
    const urls = (item as GarageItem & { photoUrls?: string[] }).photoUrls;
    return Boolean(urls?.[0] || item.photo);
  });
  const bikes = withPhoto.filter(isBikeItem);
  const rest = withPhoto.filter((item) => !isBikeItem(item));
  return [...bikes, ...rest]
    .map((item) => {
      const urls = (item as GarageItem & { photoUrls?: string[] }).photoUrls;
      return urls?.[0] || item.photo || "";
    })
    .filter(Boolean);
}

export async function loadPublicGarages(
  opts?: LoaderOpts,
): Promise<PublicGarageSummary[]> {
  const [profiles, items] = await Promise.all([
    loadPublicProfiles(opts),
    loadPublicGarageItems(opts),
  ]);
  const byHandle = new Map(profiles.map((p) => [p.handle, p]));
  const grouped = new Map<string, PublicGarageSummary>();

  for (const item of items) {
    const person = byHandle.get(item.ownerHandle);
    if (!person) continue;
    const existing = grouped.get(person.handle);
    const nextItems = [...(existing?.items || []), item];
    grouped.set(person.handle, {
      key: person.userId || person.handle,
      person,
      name: `${person.name.split(" ")[0] || "Member"}'s garage`,
      photos: garageCoverPhotos(nextItems),
      items: nextItems,
      bikeCount: nextItems.filter(isBikeItem).length,
      location: person.loc.split(",")[0]?.trim() || person.loc,
    });
  }

  return [...grouped.values()]
    .filter((row) => row.items.length > 0)
    .sort((a, b) => {
      if (b.photos.length !== a.photos.length) return b.photos.length - a.photos.length;
      return b.bikeCount - a.bikeCount || b.items.length - a.items.length;
    });
}

export async function loadPublicGarageForHandle(
  handle: string,
  opts?: LoaderOpts,
): Promise<{ person: Person; items: RemoteGarageItem[]; photos: string[] } | null> {
  const person = await loadPublicProfile(handle, opts);
  if (!person?.userId) return null;
  const items = await loadPublicGarageItems({ ...opts, ownerId: person.userId });
  return { person, items, photos: garageCoverPhotos(items) };
}

export async function loadPublicMarketItems(opts?: LoaderOpts): Promise<GarageItem[]> {
  const [garage, listings] = await Promise.all([
    loadPublicGarageItems(opts),
    loadPublicListings(opts),
  ]);
  const marketStatuses = new Set(["For sale", "Open to offers", "Trade only"]);
  const fromGarage = garage.filter((item) => marketStatuses.has(item.status));
  return [...fromGarage, ...listings];
}

export function publicItemTitle(item: GarageItem): string {
  return itemDisplayTitle(item.name, item.year) || item.name || "Garage item";
}

export function publicItemPhoto(item: GarageItem & { photoUrls?: string[] }): string | null {
  return item.photoUrls?.[0] || item.photo || null;
}
