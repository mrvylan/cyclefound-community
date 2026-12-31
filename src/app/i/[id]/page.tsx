import { ItemPageClient } from "@/components/garage/ItemPageClient";
import { JsonLd } from "@/components/seo/JsonLd";
import {
  loadPublicItem,
  publicItemPhoto,
  publicItemTitle,
} from "@/lib/community/publicLoaders";
import { absoluteUrl, pageMetadata } from "@/lib/seo/site";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const loaded = await loadPublicItem(id);
  if (!loaded) {
    return pageMetadata({
      title: "Garage item",
      description: "This garage item is unavailable.",
      path: `/i/${id}`,
    });
  }
  const title = publicItemTitle(loaded.item);
  const photo = publicItemPhoto(loaded.item);
  return pageMetadata({
    title,
    description:
      loaded.item.description ||
      `${title} in ${loaded.owner.name}'s garage on Cycle Found.`,
    path: `/i/${id}`,
    image: photo || absoluteUrl(`/i/${id}/opengraph-image`),
    imageAlt: title,
  });
}

export default async function ItemPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const loaded = await loadPublicItem(id);
  if (!loaded) {
    return <ItemPageClient id={id} />;
  }

  const title = publicItemTitle(loaded.item);
  const photo = publicItemPhoto(loaded.item);
  const forSale = loaded.item.status === "For sale";
  const price = String(loaded.item.ask || "").replace(/[^0-9.]/g, "");

  return (
    <>
      {forSale ? (
        <JsonLd
          data={{
            "@context": "https://schema.org",
            "@type": "Product",
            name: title,
            description: loaded.item.description || title,
            image: photo || undefined,
            brand: loaded.item.manufacturer
              ? { "@type": "Brand", name: loaded.item.manufacturer }
              : undefined,
            offers: {
              "@type": "Offer",
              url: absoluteUrl(`/i/${id}`),
              availability: "https://schema.org/InStock",
              priceCurrency: "USD",
              ...(price ? { price } : {}),
              seller: { "@type": "Person", name: loaded.owner.name },
            },
          }}
        />
      ) : null}
      <ItemPageClient
        id={id}
        initialItem={loaded.item}
        initialOwner={loaded.owner}
      />
    </>
  );
}
