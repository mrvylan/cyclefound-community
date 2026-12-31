import { cookies } from "next/headers";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { isPersonaAdminEmail } from "@/lib/bots/admin";
import { DEMO_MODE_COOKIE } from "@/lib/community/demoVisibility";
import { DemoModeToggle } from "@/components/admin/DemoModeToggle";

/** Visible only to admins while demo mode is on. */
export async function DemoModeBanner() {
  const cookieStore = await cookies();
  if (cookieStore.get(DEMO_MODE_COOKIE)?.value !== "1") return null;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!isPersonaAdminEmail(user?.email)) return null;

  return (
    <div
      className="border-b border-line bg-ink px-4 py-2.5 text-[13px] leading-[1.45] text-white"
      role="status"
    >
      <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 sm:px-8">
        <p className="m-0 min-w-0 flex-1">
          <span className="font-mono text-[12px] font-medium tracking-wide uppercase text-accent-bright">
            Demo mode
          </span>
          <span className="mx-2 text-on-dark-muted">·</span>
          Persona and test accounts are visible only to admins.
        </p>
        <div className="flex items-center gap-3">
          <Link
            href="/admin/personas"
            className="font-semibold text-white no-underline hover:text-accent-bright"
          >
            Admin
          </Link>
          <DemoModeToggle initialEnabled />
        </div>
      </div>
    </div>
  );
}
