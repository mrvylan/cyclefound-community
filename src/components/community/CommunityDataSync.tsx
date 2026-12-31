"use client";

import { useEffect } from "react";
import { hydrateCommunityDirectory } from "@/lib/community/directory-cache";
import { fetchCommunityQuestions } from "@/lib/community/questionsRemote";

/** Load Supabase members, listings, and public questions into client caches. */
export function CommunityDataSync() {
  useEffect(() => {
    void hydrateCommunityDirectory({ force: true });
    void fetchCommunityQuestions().catch(() => undefined);
  }, []);
  return null;
}
