import { notFound } from "next/navigation";
import {
  loadProfileVisibility,
  isDemoProfile,
  serviceClient,
  viewerCanSeeDemo,
} from "@/lib/community/demoVisibility";

export default async function QuestionLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const admin = serviceClient();
  if (!admin) return children;

  const { data: question } = await admin
    .from("community_questions")
    .select("id, asker_id")
    .eq("id", id)
    .maybeSingle();
  if (!question) return children;

  if (await viewerCanSeeDemo()) return children;

  const profiles = await loadProfileVisibility(admin, [
    String((question as { asker_id: string }).asker_id),
  ]);
  const asker = profiles.get(String((question as { asker_id: string }).asker_id));
  if (isDemoProfile(asker)) notFound();

  return children;
}
