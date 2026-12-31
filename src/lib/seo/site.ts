import type { Metadata } from "next";
import { LEGAL_ORIGIN } from "@/lib/legal";

export const SITE_ORIGIN = LEGAL_ORIGIN;
export const SITE_NAME = "Cycle Found";
export const DEFAULT_DESCRIPTION =
  "A community hub for bike people. Ask questions, document your garage, share what you know.";

export function absoluteUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return `${SITE_ORIGIN}${normalized}`;
}

export function clipDescription(text: string, max = 160): string {
  const clean = String(text || "")
    .replace(/\s+/g, " ")
    .trim();
  if (!clean) return DEFAULT_DESCRIPTION;
  if (clean.length <= max) return clean;
  return `${clean.slice(0, max - 1).trimEnd()}…`;
}

export function pageMetadata(opts: {
  title: string;
  description: string;
  path: string;
  image?: string | null;
  imageAlt?: string;
  type?: "website" | "article" | "profile";
  /** Skip the layout `%s · Cycle Found` template. */
  absoluteTitle?: boolean;
}): Metadata {
  const url = absoluteUrl(opts.path);
  const description = clipDescription(opts.description);
  const image = opts.image || absoluteUrl("/opengraph-image");
  const images = [{ url: image, alt: opts.imageAlt || opts.title }];

  return {
    title: opts.absoluteTitle ? { absolute: opts.title } : opts.title,
    description,
    alternates: { canonical: url },
    openGraph: {
      title: opts.title,
      description,
      url,
      siteName: SITE_NAME,
      type: opts.type || "website",
      locale: "en_US",
      images,
    },
    twitter: {
      card: "summary_large_image",
      title: opts.title,
      description,
      images: [image],
    },
  };
}
