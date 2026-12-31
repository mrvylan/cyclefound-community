import { loadPublicGarageForHandle } from "@/lib/community/publicLoaders";
import { getMemberName } from "@/lib/community/memberDisplay";
import { OG_SIZE, photoOgImage } from "@/lib/seo/ogPhoto";

export const alt = "Cycle Found garage";
export const size = OG_SIZE;
export const contentType = "image/png";

export default async function GarageOpenGraphImage({
  params,
}: {
  params: Promise<{ handle: string }>;
}) {
  const { handle: raw } = await params;
  const handle = String(raw || "").trim().toLowerCase();
  const garage = await loadPublicGarageForHandle(handle, { publicOnly: true });
  const title = garage ? getMemberName(garage.person) : "Garage";
  return photoOgImage({
    photoUrl: garage?.photos[0] || null,
    eyebrow: "Cycle Found · Garage",
    title,
    detail: garage?.person.loc,
  });
}
