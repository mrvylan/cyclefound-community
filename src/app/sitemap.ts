import type { MetadataRoute } from "next";
import {
  loadPublicGarageItems,
  loadPublicGarages,
  loadPublicListings,
  loadPublicProfiles,
  loadPublicQuestions,
} from "@/lib/community/publicLoaders";
import { LEGAL } from "@/lib/legal";
import { absoluteUrl } from "@/lib/seo/site";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const publicOnly = { publicOnly: true };
  const [questions, profiles, garages, items, listings] = await Promise.all([
    loadPublicQuestions(publicOnly),
    loadPublicProfiles(publicOnly),
    loadPublicGarages(publicOnly),
    loadPublicGarageItems(publicOnly),
    loadPublicListings(publicOnly),
  ]);

  const staticRoutes: MetadataRoute.Sitemap = [
    { url: absoluteUrl("/"), changeFrequency: "daily", priority: 1 },
    { url: absoluteUrl("/garages"), changeFrequency: "daily", priority: 0.9 },
    { url: absoluteUrl("/members"), changeFrequency: "daily", priority: 0.8 },
    { url: absoluteUrl("/market"), changeFrequency: "daily", priority: 0.8 },
    { url: absoluteUrl("/experts"), changeFrequency: "weekly", priority: 0.5 },
    { url: absoluteUrl(LEGAL.terms), changeFrequency: "yearly", priority: 0.2 },
    { url: absoluteUrl(LEGAL.privacy), changeFrequency: "yearly", priority: 0.2 },
    { url: absoluteUrl(LEGAL.copyright), changeFrequency: "yearly", priority: 0.2 },
    {
      url: absoluteUrl(LEGAL.communityGuidelines),
      changeFrequency: "yearly",
      priority: 0.3,
    },
  ];

  return [
    ...staticRoutes,
    ...questions.map((q) => ({
      url: absoluteUrl(`/q/${q.id}`),
      changeFrequency: "weekly" as const,
      priority: 0.7,
    })),
    ...profiles.map((person) => ({
      url: absoluteUrl(`/u/${person.handle}`),
      changeFrequency: "weekly" as const,
      priority: 0.6,
    })),
    ...garages.map((garage) => ({
      url: absoluteUrl(`/u/${garage.person.handle}/garage`),
      changeFrequency: "weekly" as const,
      priority: 0.8,
    })),
    ...items.map((item) => ({
      url: absoluteUrl(`/i/${item.id}`),
      changeFrequency: "weekly" as const,
      priority: 0.7,
    })),
    ...listings.map((item) => ({
      url: absoluteUrl(`/i/${item.id}`),
      changeFrequency: "weekly" as const,
      priority: 0.7,
    })),
  ];
}
