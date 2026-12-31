"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useAuth } from "@/components/auth/AuthProvider";
import {
  getMergedPerson,
  getSessionHandle,
  subscribeStore,
} from "@/lib/data/local-store";

const DISMISS_KEY = "cf_display_name_prompt_dismissed";

export function DisplayNamePrompt() {
  const pathname = usePathname();
  const { ready, user, handleResolved } = useAuth();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    function sync() {
      if (!ready || !handleResolved || !user) {
        setVisible(false);
        return;
      }
      if (pathname === "/onboarding" || pathname === "/settings/profile") {
        setVisible(false);
        return;
      }
      try {
        if (window.localStorage.getItem(DISMISS_KEY) === "1") {
          setVisible(false);
          return;
        }
      } catch {
        /* private mode */
      }
      const handle = getSessionHandle();
      const person = handle ? getMergedPerson(handle) : undefined;
      setVisible(Boolean(handle && person && !person.displayName?.trim()));
    }
    sync();
    return subscribeStore(sync);
  }, [ready, user, handleResolved, pathname]);

  if (!visible) return null;

  function dismiss() {
    try {
      window.localStorage.setItem(DISMISS_KEY, "1");
    } catch {
      /* private mode */
    }
    setVisible(false);
  }

  return (
    <div
      role="status"
      className="border-b border-accent-soft-border bg-accent-soft px-4 py-3"
    >
      <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-3 px-4 sm:px-8">
        <p className="m-0 min-w-0 flex-1 text-[14px] leading-[1.45] text-ink">
          Add a display name so other members can recognize you.{" "}
          <Link
            href="/settings/profile"
            className="font-semibold text-accent-hover no-underline hover:text-accent"
          >
            Add display name
          </Link>
        </p>
        <button
          type="button"
          onClick={dismiss}
          className="inline-flex h-11 items-center px-2 text-[13px] font-semibold text-accent-hover"
        >
          Dismiss
        </button>
      </div>
    </div>
  );
}
