import {
  loadPublicItem,
  publicItemPhoto,
  publicItemTitle,
} from "@/lib/community/publicLoaders";
import { OG_SIZE, photoOgImage } from "@/lib/seo/ogPhoto";

export const alt = "Cycle Found garage item";
export const size = OG_SIZE;
export const contentType = "image/png";

export default async function ItemOpenGraphImage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const loaded = await loadPublicItem(id, { publicOnly: true });
  const title = loaded ? publicItemTitle(loaded.item) : "Garage item";
  return photoOgImage({
    photoUrl: loaded ? publicItemPhoto(loaded.item) : null,
    eyebrow: "Cycle Found · Garage",
    title,
    detail: loaded?.owner.name,
  });
}
