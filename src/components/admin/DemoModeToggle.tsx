"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function DemoModeToggle({
  initialEnabled = false,
}: {
  initialEnabled?: boolean;
}) {
  const router = useRouter();
  const [enabled, setEnabled] = useState(initialEnabled);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function setDemoMode(next: boolean) {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/admin/demo-mode", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled: next }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        enabled?: boolean;
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || "Could not update demo mode.");
      setEnabled(Boolean(data.enabled));
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update demo mode.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col items-start gap-1">
      <button
        type="button"
        disabled={busy}
        onClick={() => void setDemoMode(!enabled)}
        className="inline-flex h-11 items-center rounded-[10px] border border-line bg-white px-3.5 text-[14px] font-semibold text-ink hover:bg-ground disabled:opacity-60"
      >
        {enabled ? "Turn off demo mode" : "Turn on demo mode"}
      </button>
      {error ? (
        <p role="alert" className="m-0 text-[13px] text-[#9B2C2C]">
          {error}
        </p>
      ) : null}
    </div>
  );
}
