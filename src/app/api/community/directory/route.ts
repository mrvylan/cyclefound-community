import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { isHiddenMember } from "@/lib/community/hidden-members";
import {
  isDemoProfile,
  loadDemoProfileIds,
  viewerCanSeeDemo,
} from "@/lib/community/demoVisibility";

export const runtime = "nodejs";

/**
 * Public community directory — limited profile fields for all members.
 * Uses the shared Cycle Found service role (server-only) because profiles RLS
 * is own-row. Never expose the service key to the browser.
 */
export async function GET() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !serviceKey) {
    return NextResponse.json(
      {
        error:
          "Community directory is not configured. Add SUPABASE_SERVICE_ROLE_KEY to the Community server environment (same secret as Cycle Found marketplace).",
        members: [],
      },
      { status: 503 },
    );
  }

  const supabase = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const includeDemo = await viewerCanSeeDemo();
  const selectWithDemo =
    "id, handle, display_name, bio, avatar_url, city, state, created_at, is_founding_member, member_number, is_test_account, is_bot, is_demo";
  const selectFallback =
    "id, handle, display_name, bio, avatar_url, city, state, created_at, is_founding_member, member_number, is_test_account, is_bot";

  type DirectoryRow = {
    id: string;
    handle: string | null;
    display_name: string | null;
    bio: string | null;
    avatar_url: string | null;
    city: string | null;
    state: string | null;
    created_at: string | null;
    is_founding_member: boolean | null;
    member_number: number | null;
    is_test_account: boolean | null;
    is_bot: boolean | null;
    is_demo?: boolean | null;
  };

  const first = await supabase
    .from("profiles")
    .select(selectWithDemo)
    .not("handle", "is", null)
    .order("created_at", { ascending: false })
    .limit(500);

  let data = (first.data || null) as DirectoryRow[] | null;
  let error = first.error;

  if (error) {
    const fallback = await supabase
      .from("profiles")
      .select(selectFallback)
      .not("handle", "is", null)
      .order("created_at", { ascending: false })
      .limit(500);
    data = (fallback.data || null) as DirectoryRow[] | null;
    error = fallback.error;
  }

  if (error) {
    return NextResponse.json({ error: error.message, members: [] }, { status: 500 });
  }

  const members = (data || []).filter((row) => {
    const handle = String(row.handle || "").trim();
    if (!handle || !row.id) return false;
    if (!includeDemo && isDemoProfile(row)) return false;
    if (row.is_test_account && !includeDemo) return false;
    return !isHiddenMember({ name: handle, userId: row.id });
  });

  const foundingAssigned = members.filter(
    (m) => m.is_founding_member && !isDemoProfile(m),
  ).length;

  let foundingSpotsMinRealMembers = 30;
  try {
    const { data: setting } = await supabase
      .from("community_settings")
      .select("value_int")
      .eq("key", "founding_spots_min_real_members")
      .maybeSingle();
    if (typeof setting?.value_int === "number") {
      foundingSpotsMinRealMembers = setting.value_int;
    }
  } catch {
    /* default 30 */
  }

  const demoIds = includeDemo ? new Set<string>() : await loadDemoProfileIds(supabase);

  // Live Q&A counts from shared Community tables (not localStorage / preview).
  const askedBy = new Map<string, number>();
  const answeredBy = new Map<string, number>();
  const acceptedBy = new Map<string, number>();
  try {
    const ids = members.map((m) => String(m.id));
    if (ids.length) {
      const { data: questions } = await supabase
        .from("community_questions")
        .select("id, asker_id")
        .in("asker_id", ids);
      const publicQuestionIds = new Set<string>();
      for (const row of questions || []) {
        const asker = String((row as { asker_id: string }).asker_id);
        if (demoIds.has(asker)) continue;
        publicQuestionIds.add(String((row as { id: string }).id));
        askedBy.set(asker, (askedBy.get(asker) || 0) + 1);
      }

      const { data: answers } = await supabase
        .from("community_answers")
        .select("author_id, accepted, question_id")
        .in("author_id", ids);
      const answerQuestionIds = [
        ...new Set(
          (answers || []).map((row) =>
            String((row as { question_id: string }).question_id),
          ),
        ),
      ];
      const questionAsker = new Map<string, string>();
      if (answerQuestionIds.length) {
        const { data: answerQuestions } = await supabase
          .from("community_questions")
          .select("id, asker_id")
          .in("id", answerQuestionIds);
        for (const q of answerQuestions || []) {
          questionAsker.set(
            String((q as { id: string }).id),
            String((q as { asker_id: string }).asker_id),
          );
        }
      }
      for (const row of answers || []) {
        const author = String((row as { author_id: string }).author_id);
        const qid = String((row as { question_id: string }).question_id);
        if (demoIds.has(author)) continue;
        const asker = questionAsker.get(qid);
        if (!includeDemo && (!asker || demoIds.has(asker))) continue;
        answeredBy.set(author, (answeredBy.get(author) || 0) + 1);
        if ((row as { accepted?: boolean }).accepted) {
          acceptedBy.set(author, (acceptedBy.get(author) || 0) + 1);
        }
      }
    }
  } catch {
    // Tables may not be migrated yet — leave counts at 0.
  }

  const withActivity = members.map((m) => {
    const id = String(m.id);
    return {
      ...m,
      asked: askedBy.get(id) || 0,
      answered: answeredBy.get(id) || 0,
      accepted: acceptedBy.get(id) || 0,
    };
  });

  return NextResponse.json({
    members: withActivity,
    foundingAssigned,
    foundingSpotsMinRealMembers,
    demoMode: includeDemo,
  });
}
