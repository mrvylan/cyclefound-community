import { MarketPageClient } from "@/components/market/MarketPageClient";
import { loadPublicMarketItems } from "@/lib/community/publicLoaders";
import { pageMetadata } from "@/lib/seo/site";

export const metadata = pageMetadata({
  title: "Market",
  description:
    "Bikes and parts from Cycle Found members. Asking prices are estimates — confirm details with the owner.",
  path: "/market",
});

export default async function MarketPage() {
  const listings = await loadPublicMarketItems();
  return <MarketPageClient initialListings={listings} serverLoaded />;
}
