import { pageMetadata } from "@/lib/seo/site";

export const metadata = pageMetadata({
  title: "Members",
  description: "Meet the riders, mechanics, and collectors on Cycle Found.",
  path: "/members",
});

export default function MembersLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
