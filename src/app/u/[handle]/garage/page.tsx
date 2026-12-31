import { notFound } from "next/navigation";
import { GaragePageClient } from "@/components/garage/GaragePageClient";
import { loadPublicGarageForHandle } from "@/lib/community/publicLoaders";
import { isValidMemberHandle } from "@/lib/data/handles";
import { absoluteUrl, pageMetadata } from "@/lib/seo/site";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ handle: string }>;
}) {
  const { handle: raw } = await params;
  const handle = String(raw || "").trim().toLowerCase();
  const garage = await loadPublicGarageForHandle(handle);
  const name = garage
    ? `${garage.person.name.split(" ")[0] || "Member"}'s garage`
    : `@${handle}'s garage`;
  return pageMetadata({
    title: name,
    description: garage
      ? `${name} on Cycle Found. ${garage.items.length} item${garage.items.length === 1 ? "" : "s"}${garage.person.loc ? ` · ${garage.person.loc}` : ""}.`
      : `Garage for @${handle} on Cycle Found.`,
    path: `/u/${handle}/garage`,
    image: garage?.photos[0] || absoluteUrl(`/u/${handle}/garage/opengraph-image`),
    imageAlt: name,
    type: "profile",
  });
}

export default async function GaragePage({
  params,
}: {
  params: Promise<{ handle: string }>;
}) {
  const { handle: raw } = await params;
  const handle = String(raw || "").trim().toLowerCase();
  if (!isValidMemberHandle(handle)) notFound();
  const garage = await loadPublicGarageForHandle(handle);
  if (!garage) notFound();

  return (
    <GaragePageClient
      handle={handle}
      initialPerson={garage.person}
      initialItems={garage.items}
    />
  );
}
