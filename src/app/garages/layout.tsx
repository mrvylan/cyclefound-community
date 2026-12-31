import { pageMetadata } from "@/lib/seo/site";

export const metadata = pageMetadata({
  title: "Garages",
  description:
    "Browse real bikes from Cycle Found members. Photos, stories, and what’s in the garage.",
  path: "/garages",
});

export default function GaragesLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
