"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { PhotoPicker } from "@/components/forms/PhotoPicker";
import { HandlePicker } from "@/components/forms/HandlePicker";
import { OnboardingExpertise } from "@/components/forms/OnboardingExpertise";
import { useAuth } from "@/components/auth/AuthProvider";
import { authHref } from "@/lib/auth/redirects";
import {
  getSessionHandle,
  postItem,
  saveProfilePatch,
  setSessionHandle,
} from "@/lib/data/local-store";
import { normalizeSkillLabels } from "@/lib/skills/taxonomy";
import {
  DISPLAY_NAME_HELPER,
  formatDisplayNamePrefill,
  validateDisplayName,
} from "@/lib/community/memberDisplay";
import { Check } from "lucide-react";

type Step = 1 | 2 | 3 | 4;

const STEP_LABELS: Record<Step, string> = {
  1: "Username",
  2: "Expertise",
  3: "Garage",
  4: "Wanted",
};

export default function OnboardingPage() {
  const router = useRouter();
  const { ready, user, profile, handleResolved, refresh, setKnownHandle } =
    useAuth();
  /** True after claiming in this visit — stay for optional steps 2–4. */
  const stayForOptionalSteps = useRef(false);
  const [step, setStep] = useState<Step>(1);
  const [handle, setHandle] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [displayNamePrefillDone, setDisplayNamePrefillDone] = useState(false);
  const [handleReady, setHandleReady] = useState(false);
  const [claiming, setClaiming] = useState(false);
  const [skills, setSkills] = useState<string[]>([]);
  const [expertiseHelp, setExpertiseHelp] = useState("");
  const [photos, setPhotos] = useState<string[]>([]);
  const [title, setTitle] = useState("");
  const [year, setYear] = useState("");
  const [wantedText, setWantedText] = useState("");
  const [error, setError] = useState("");
  const [bootstrapped, setBootstrapped] = useState(false);
  const [completed, setCompleted] = useState<Partial<Record<Step, boolean>>>({});

  useEffect(() => {
    if (!ready) return;
    if (!user) {
      setBootstrapped(true);
      router.replace(authHref("join", "/onboarding"));
    }
  }, [ready, user, router]);

  // Returning members who already claimed a username — leave onboarding.
  // Fresh claims in this visit set stayForOptionalSteps to continue 2–4.
  useEffect(() => {
    if (!ready || !handleResolved || !user) return;
    const claimed = String(profile?.handle || "").trim();
    if (!claimed || stayForOptionalSteps.current) return;
    setSessionHandle(claimed);
    router.replace("/");
  }, [ready, handleResolved, user, profile?.handle, router]);

  // Never show steps 2–4 until AuthProvider has the claimed username —
  // otherwise Finish/Skip can bounce home and RequireHandle sends you back.
  useEffect(() => {
    if (!ready || !handleResolved) return;
    if (!profile?.handle && step > 1) setStep(1);
  }, [ready, handleResolved, profile?.handle, step]);

  useEffect(() => {
    if (!ready || !user || displayNamePrefillDone) return;
    const full =
      profile?.fullName ||
      String(user.user_metadata?.full_name || user.user_metadata?.name || "").trim();
    if (full) setDisplayName(formatDisplayNamePrefill(full));
    setDisplayNamePrefillDone(true);
  }, [ready, user, profile?.fullName, displayNamePrefillDone]);

  useEffect(() => {
    if (!ready || !user || bootstrapped) return;
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch("/api/profile/handle?suggest=1", {
          cache: "no-store",
        });
        const data = (await res.json()) as {
          suggested?: string;
          current?: string | null;
        };
        if (cancelled) return;
        if (data.current) {
          const claimed = String(data.current).trim().toLowerCase();
          setSessionHandle(claimed);
          setHandle(claimed);
          setKnownHandle(claimed);
          // Existing username → leave onboarding (effect above also routes home).
          router.replace("/");
          return;
        }
        if (data.suggested) {
          setHandle(data.suggested);
        }
      } catch {
        /* keep empty; user can type */
      } finally {
        if (!cancelled) setBootstrapped(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [ready, user, bootstrapped, setKnownHandle, router]);

  const onAvailability = useCallback(
    (state: {
      checking: boolean;
      available: boolean;
      error: string;
      suggestions: string[];
    }) => {
      setHandleReady(!state.checking && state.available);
    },
    [],
  );

  async function claimHandleAndContinue() {
    setError("");
    setClaiming(true);
    try {
      let cleanedDisplay = "";
      try {
        cleanedDisplay = validateDisplayName(displayName);
      } catch (err) {
        throw err instanceof Error ? err : new Error("Invalid display name.");
      }
      const res = await fetch("/api/profile/handle", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          handle,
          initial: true,
          displayName: cleanedDisplay,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        handle?: string;
        error?: string;
        suggestions?: string[];
      };
      if (!res.ok || !data.ok || !data.handle) {
        setError(data.error || "Could not claim that username.");
        if (data.suggestions?.[0]) setHandle(data.suggestions[0]);
        return;
      }
      stayForOptionalSteps.current = true;
      setSessionHandle(data.handle);
      setHandle(data.handle);
      setKnownHandle(data.handle);
      saveProfilePatch(data.handle, {
        displayName: cleanedDisplay || undefined,
        claimedHandle: data.handle,
      });
      setCompleted((c) => ({ ...c, 1: true }));
      // Hydrate without clearing the optimistic handle; then continue wizard.
      void refresh();
      setStep(2);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not claim username.");
    } finally {
      setClaiming(false);
    }
  }

  function sessionOrClaimed() {
    return profile?.handle || handle || getSessionHandle() || "";
  }

  /** Later steps stay locked until the auth profile has a claimed username. */
  const usernameSaved = Boolean(profile?.handle);

  function persistSkills(nextSkills = skills, help = expertiseHelp) {
    const h = sessionOrClaimed();
    if (!h) return;
    setSessionHandle(h);
    const bioStart = help.trim().slice(0, 160);
    const existingBio = (profile?.bio || "").trim();
    let bio: string | undefined;
    if (bioStart) {
      if (!existingBio) bio = bioStart;
      else if (existingBio.startsWith(bioStart)) bio = existingBio;
      else bio = `${bioStart}${existingBio ? `\n\n${existingBio}` : ""}`;
    }
    saveProfilePatch(h, {
      skills: normalizeSkillLabels(nextSkills, 5),
      claimedHandle: h,
      ...(bio !== undefined ? { bio } : {}),
    });
  }

  function finishExpertise() {
    persistSkills(skills, expertiseHelp);
    setCompleted((c) => ({ ...c, 2: true }));
    setStep(3);
  }

  function leaveOnboarding() {
    const claimed = String(profile?.handle || "").trim();
    if (!handleResolved || !claimed) {
      setError("Claim a username first so we can finish setting up your account.");
      setStep(1);
      return false;
    }
    return claimed;
  }

  function onFinishWanted() {
    const h = leaveOnboarding();
    if (!h) return;
    const wantedLines = wantedText
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean)
      .slice(0, 8);
    saveProfilePatch(h, {
      skills: normalizeSkillLabels(skills),
      wantedLines,
      claimedHandle: h,
    });
    router.replace("/?onboarded=1");
  }

  function onAddItem() {
    setError("");
    if (!title.trim()) {
      setError("Add a title for your first item.");
      return;
    }
    if (!photos.length) {
      setError("Add at least one photo.");
      return;
    }
    const h = sessionOrClaimed();
    if (h) setSessionHandle(h);
    persistSkills();
    postItem({
      title: title.trim(),
      category: "Complete bikes",
      year: year.trim() || "—",
      condition: "Good",
      status: "Not for sale",
      askingPrice: "",
      ownerEstValue: "",
      description: "",
      notes: "",
      provenance: "",
      photoDataUrls: photos,
    });
    setCompleted((c) => ({ ...c, 3: true }));
    setStep(4);
  }

  if (!ready || !bootstrapped) {
    return (
      <div className="mx-auto max-w-[640px] px-8 py-16 text-[15px] text-muted">
        Loading…
      </div>
    );
  }

  const stepTitle =
    step === 1
      ? "Pick a username"
      : step === 2
        ? "What do you know about bikes?"
        : step === 3
          ? "Add something to your garage"
          : "Anything you’re looking for?";

  const stepLead =
    step === 1
      ? "This is how riders find and mention you. You can add your expertise, garage, and wanted list next. They’re optional."
      : step === 2
        ? "Pick up to 5 things you can help riders with. They’re public: shown on your profile and in Members search."
        : step === 3
          ? "One bike or part is enough — photos help the community know what you ride."
          : "Optional — one part per line.";

  return (
    <div className="mx-auto max-w-[640px] px-8 py-10 pb-16">
      <p className="eyebrow m-0">Step {step} of 4</p>
      <h1 className="section-title m-0 text-[clamp(36px,5vw,52px)]">{stepTitle}</h1>
      <p className="mt-2 text-[15px] text-muted-2">{stepLead}</p>

      <ol className="mt-5 flex list-none flex-wrap gap-2 p-0 font-mono text-[12px] tracking-wide uppercase">
        {([1, 2, 3, 4] as Step[]).map((n) => {
          const locked = n > 1 && !usernameSaved;
          const active = step === n;
          const done = Boolean(completed[n]) || (n === 1 && usernameSaved && step > 1);
          return (
            <li
              key={n}
              className={`inline-flex items-center gap-1 rounded-full px-3 py-1 ${
                active
                  ? "bg-ink text-white"
                  : locked
                    ? "bg-ground text-muted/50"
                    : done
                      ? "bg-accent-soft text-accent-hover"
                      : "bg-ground text-muted"
              }`}
              aria-current={active ? "step" : undefined}
              aria-disabled={locked || undefined}
            >
              {STEP_LABELS[n]}
              {done && !active ? (
                <>
                  {" "}
                  <Check className="size-3 stroke-[2.5]" aria-hidden />
                  <span className="sr-only">completed</span>
                </>
              ) : null}
            </li>
          );
        })}
      </ol>

      {step === 1 ? (
        <section className="mt-8 flex flex-col gap-4">
          <label className="flex flex-col gap-1.5 text-[14px] font-semibold">
            Display name
            <input
              value={displayName}
              onChange={(e) => {
                setDisplayName(e.target.value.slice(0, 40));
                setError("");
              }}
              placeholder="e.g. Dylan S."
              maxLength={40}
              required
              disabled={claiming}
              className="h-11 rounded-[10px] border border-[#D4D3CD] px-3.5 text-[15px] font-normal outline-none focus:border-accent"
            />
            <span className="text-[13px] font-normal text-muted">
              {DISPLAY_NAME_HELPER}
            </span>
          </label>
          <HandlePicker
            value={handle}
            onChange={(v) => {
              setHandle(v);
              setError("");
            }}
            onAvailability={onAvailability}
            disabled={claiming}
          />
          {error ? (
            <p className="m-0 text-[14px] text-[#9B1C1C]" role="alert">
              {error}
            </p>
          ) : null}
          <button
            type="button"
            disabled={!handleReady || claiming || !displayName.trim()}
            onClick={() => void claimHandleAndContinue()}
            className="inline-flex h-11 items-center justify-center rounded-[10px] bg-accent px-4 text-[14px] font-bold text-white hover:bg-accent-hover disabled:opacity-50"
          >
            {claiming ? "Claiming…" : "Continue"}
          </button>
        </section>
      ) : null}

      {step === 2 ? (
        <section className="mt-8">
          <OnboardingExpertise
            value={skills}
            onChange={setSkills}
            helpText={expertiseHelp}
            onHelpTextChange={setExpertiseHelp}
            onContinue={() => finishExpertise()}
            onSkip={() => finishExpertise()}
          />
        </section>
      ) : null}

      {step === 3 ? (
        <section className="mt-8 flex flex-col gap-4">
          <PhotoPicker photos={photos} onChange={setPhotos} max={4} />
          <label className="flex flex-col gap-1.5 text-[14px] font-semibold">
            Title
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="1984 Colnago Super"
              className="h-11 rounded-[10px] border border-[#D4D3CD] px-3.5 text-[15px] font-normal outline-none focus:border-accent"
            />
          </label>
          <label className="flex flex-col gap-1.5 text-[14px] font-semibold">
            Year (optional)
            <input
              value={year}
              onChange={(e) => setYear(e.target.value)}
              placeholder="1984"
              className="h-11 rounded-[10px] border border-[#D4D3CD] px-3.5 text-[15px] font-normal outline-none focus:border-accent"
            />
          </label>
          {error ? (
            <p className="m-0 text-[14px] text-[#9B1C1C]" role="alert">
              {error}
            </p>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onAddItem}
              className="inline-flex h-11 items-center rounded-[10px] bg-accent px-4 text-[14px] font-bold text-white hover:bg-accent-hover"
            >
              Save & continue
            </button>
            <button
              type="button"
              onClick={() => {
                persistSkills();
                setCompleted((c) => ({ ...c, 3: true }));
                setStep(4);
              }}
              className="inline-flex h-11 items-center rounded-[10px] border border-line bg-white px-4 text-[14px] font-semibold"
            >
              Skip garage
            </button>
          </div>
        </section>
      ) : null}

      {step === 4 ? (
        <section className="mt-8 flex flex-col gap-4">
          <textarea
            rows={5}
            value={wantedText}
            onChange={(e) => setWantedText(e.target.value)}
            placeholder={"Cinelli 1A stem, 110 mm\nBrooks Team Pro, copper rails"}
            className="rounded-[10px] border border-[#D4D3CD] bg-white px-3.5 py-3 font-mono text-[14px] leading-[1.55] outline-none focus:border-accent"
          />
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onFinishWanted}
              className="inline-flex h-11 items-center rounded-[10px] bg-accent px-4 text-[14px] font-bold text-white hover:bg-accent-hover"
            >
              Finish
            </button>
            <button
              type="button"
              onClick={() => {
                const h = leaveOnboarding();
                if (!h) return;
                router.replace("/?onboarded=1");
              }}
              className="inline-flex h-11 items-center rounded-[10px] border border-line bg-white px-4 text-[14px] font-semibold text-ink"
            >
              Skip
            </button>
          </div>
        </section>
      ) : null}
    </div>
  );
}
