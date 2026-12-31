import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { isPersonaAdminEmail } from "@/lib/bots/admin";
import { createClient as createServerAuthClient } from "@/lib/supabase/server";

export const DEMO_MODE_COOKIE = "cf_demo_mode";

export type ProfileVisibilityRow = {
  id: string;
  handle?: string | null;
  display_name?: string | null;
  is_demo?: boolean | null;
  is_bot?: boolean | null;
  is_test_account?: boolean | null;
};

/** Confirmed persona / test handles. Used until `is_demo` is on every row. */
const CONFIRMED_DEMO_HANDLES = new Set(["priya", "wrench", "dylan"]);

export function isDemoProfile(
  row:
    | {
        handle?: string | null;
        is_demo?: boolean | null;
        is_bot?: boolean | null;
        is_test_account?: boolean | null;
        isDemo?: boolean | null;
        isTestAccount?: boolean | null;
      }
    | null
    | undefined,
): boolean {
  if (!row) return false;
  const handle = String(row.handle || "")
    .trim()
    .toLowerCase();
  return Boolean(
    row.is_demo ||
      row.is_bot ||
      row.is_test_account ||
      row.isDemo ||
      row.isTestAccount ||
      (handle && CONFIRMED_DEMO_HANDLES.has(handle)),
  );
}

export function serviceClient(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !key) return null;
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** Admin + labeled demo-mode cookie. Never true for logged-out visitors. */
export async function viewerCanSeeDemo(): Promise<boolean> {
  const cookieStore = await cookies();
  if (cookieStore.get(DEMO_MODE_COOKIE)?.value !== "1") return false;
  const supabase = await createServerAuthClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return isPersonaAdminEmail(user?.email);
}

const FLAG_SELECT = "id, handle, display_name, is_demo, is_bot, is_test_account";
const FLAG_SELECT_FALLBACK = "id, handle, display_name, is_bot, is_test_account";

export async function loadProfileVisibility(
  admin: SupabaseClient,
  ids: string[],
): Promise<Map<string, ProfileVisibilityRow>> {
  const map = new Map<string, ProfileVisibilityRow>();
  const unique = [...new Set(ids.filter(Boolean))];
  if (!unique.length) return map;

  const first = await admin.from("profiles").select(FLAG_SELECT).in("id", unique);
  const rows = first.error
    ? (
        await admin
          .from("profiles")
          .select(FLAG_SELECT_FALLBACK)
          .in("id", unique)
      ).data
    : first.data;

  for (const row of rows || []) {
    const typed = row as ProfileVisibilityRow;
    map.set(String(typed.id), typed);
  }
  return map;
}

export async function loadDemoProfileIds(
  admin: SupabaseClient,
): Promise<Set<string>> {
  const first = await admin
    .from("profiles")
    .select("id, handle, is_demo, is_bot, is_test_account");
  const rows = first.error
    ? (await admin.from("profiles").select("id, handle, is_bot, is_test_account")).data
    : first.data;
  const ids = new Set<string>();
  for (const row of rows || []) {
    if (isDemoProfile(row as ProfileVisibilityRow)) {
      ids.add(String((row as { id: string }).id));
    }
  }
  return ids;
}

export async function profileIsPubliclyVisible(
  admin: SupabaseClient,
  opts: { userId?: string | null; handle?: string | null },
): Promise<boolean> {
  const includeDemo = await viewerCanSeeDemo();
  if (includeDemo) return true;

  let query = admin
    .from("profiles")
    .select(FLAG_SELECT)
    .limit(1);
  if (opts.userId) query = query.eq("id", opts.userId);
  else if (opts.handle) query = query.ilike("handle", opts.handle);
  else return false;

  let { data, error } = await query.maybeSingle();
  if (error) {
    let fallback = admin
      .from("profiles")
      .select(FLAG_SELECT_FALLBACK)
      .limit(1);
    if (opts.userId) fallback = fallback.eq("id", opts.userId);
    else fallback = fallback.ilike("handle", String(opts.handle));
    ({ data, error } = await fallback.maybeSingle());
  }
  if (error || !data) return false;
  return !isDemoProfile(data as ProfileVisibilityRow);
}
