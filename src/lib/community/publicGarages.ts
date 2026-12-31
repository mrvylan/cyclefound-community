import {
  getDirectoryUserId,
  isCommunityDirectoryReady,
} from "@/lib/community/directory-cache";
import { accountIdentityKey } from "@/lib/community/handles";
import {
  getGarageCoverItemId,
  getGarageItemsFor,
  listMembers,
} from "@/lib/data/local-store";
import { cityFromLoc, getGarage, type GarageItem, type Person } from "@/lib/data/seed";
import { garageCoverPhotoUrls } from "@/lib/garage/garageCover";
import { isBikeItem } from "@/lib/garage/item-types";

export type PublicGarage = {
  key: string;
  person: Person;
  name: string;
  photos: string[];
  items: GarageItem[];
  bikeCount: number;
  location: string;
};

function mergeItems(...lists: GarageItem[][]) {
  const out: GarageItem[] = [];
  const seen = new Set<string>();
  for (const list of lists) {
    for (const item of list) {
      if (seen.has(item.id)) continue;
      seen.add(item.id);
      out.push(item);
    }
  }
  return out;
}

/** Real public garages that still have at least one active item. */
export function listPublicGarages(): PublicGarage[] {
  if (!isCommunityDirectoryReady()) return [];

  const byKey = new Map<string, PublicGarage>();
  for (const person of listMembers()) {
    const userId = getDirectoryUserId(person.handle);
    const key = accountIdentityKey(person.handle, userId || undefined);
    const existing = byKey.get(key);
    const items = mergeItems(
      existing?.items || [],
      getGarageItemsFor(person.handle),
    ).filter((item) => !item.archived);
    const preferred = userId || !existing ? person : existing.person;
    const photos = garageCoverPhotoUrls(
      items,
      getGarageCoverItemId(preferred.handle) ||
        getGarageCoverItemId(person.handle) ||
        preferred.garageCoverItemId,
    );
    byKey.set(key, {
      key,
      person: preferred,
      name:
        getGarage(preferred.handle)?.name ||
        `${preferred.name.split(" ")[0] || "Member"}'s garage`,
      photos,
      items,
      bikeCount: items.filter(isBikeItem).length,
      location: cityFromLoc(preferred.loc || "").trim(),
    });
  }

  return [...byKey.values()]
    .filter((row) => row.items.length > 0)
    .sort((a, b) => {
      if (b.photos.length !== a.photos.length) return b.photos.length - a.photos.length;
      return b.bikeCount - a.bikeCount || b.items.length - a.items.length;
    });
}

export function bikeCountLabel(n: number) {
  return `${n} ${n === 1 ? "bike" : "bikes"}`;
}
