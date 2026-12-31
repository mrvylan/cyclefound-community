import { notFound } from "next/navigation";
import {
  isDemoProfile,
  loadProfileVisibility,
  serviceClient,
  viewerCanSeeDemo,
} from "@/lib/community/demoVisibility";

export default async function ItemLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const admin = serviceClient();
  if (!admin) return children;
  if (await viewerCanSeeDemo()) return children;

  const { data: bike } = await admin
    .from("garage_bikes")
    .select("id, owner_id")
    .eq("id", id)
    .maybeSingle();
  if (bike?.owner_id) {
    const profiles = await loadProfileVisibility(admin, [String(bike.owner_id)]);
    if (isDemoProfile(profiles.get(String(bike.owner_id)))) notFound();
    return children;
  }

  const { data: listing } = await admin
    .from("bike_listings")
    .select("id, seller_id")
    .eq("id", id)
    .maybeSingle();
  if (listing?.seller_id) {
    const profiles = await loadProfileVisibility(admin, [
      String(listing.seller_id),
    ]);
    if (isDemoProfile(profiles.get(String(listing.seller_id)))) notFound();
  }

  return children;
}
