import { notFound } from "next/navigation";
import {
  profileIsPubliclyVisible,
  serviceClient,
} from "@/lib/community/demoVisibility";
import { isValidMemberHandle } from "@/lib/data/handles";

export default async function MemberLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ handle: string }>;
}) {
  const { handle: raw } = await params;
  const handle = String(raw || "")
    .trim()
    .toLowerCase();
  if (!isValidMemberHandle(handle)) return children;

  const admin = serviceClient();
  if (!admin) return children;

  const visible = await profileIsPubliclyVisible(admin, { handle });
  if (!visible) {
    const { data } = await admin
      .from("profiles")
      .select("id")
      .ilike("handle", handle)
      .maybeSingle();
    if (data?.id) notFound();
  }

  return children;
}
