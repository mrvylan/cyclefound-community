"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, X } from "lucide-react";
import { membersReachedByTopics } from "@/lib/community/routing-reach";
import { readAskDraft, saveAskDraft } from "@/lib/auth/drafts";
import {
  ASK_INTENT_OPTIONS,
  intentById,
  suggestTopicsFromText,
} from "@/lib/skills/feedTopics";
import { subscribeStore } from "@/lib/data/local-store";
import { ChipRadioGroup } from "./ChipRadioGroup";
import { chipClass } from "./ui";

export function HomeAskBox({ compact = false }: { compact?: boolean }) {
  const router = useRouter();
  const [intent, setIntent] = useState(() => readAskDraft()?.intent || "");
  const [text, setText] = useState(() => readAskDraft()?.title || "");
  const [askIntent, setAskIntent] = useState(false);
  const [selectedTopics, setSelectedTopics] = useState<string[]>(
    () => readAskDraft()?.tags || [],
  );
  const [tick, setTick] = useState(0);

  useEffect(() => subscribeStore(() => setTick((n) => n + 1)), []);

  const suggestions = useMemo(() => suggestTopicsFromText(text), [text]);

  useEffect(() => {
    const title = text.trim();
    if (!title && !intent) return;
    saveAskDraft({
      title: title.slice(0, 200),
      body: "",
      tags: selectedTopics,
      intent: intent || undefined,
    });
  }, [text, intent, selectedTopics]);

  function toggleTopic(label: string) {
    setSelectedTopics((cur) => {
      if (cur.includes(label)) return cur.filter((t) => t !== label);
      return [...cur, label];
    });
  }

  function goAsk(nextIntent: string) {
    const title = text.trim().slice(0, 200);
    saveAskDraft({
      title,
      body: "",
      tags: selectedTopics,
      intent: nextIntent || undefined,
    });
    const params = new URLSearchParams();
    if (nextIntent) params.set("intent", nextIntent);
    if (selectedTopics.length) params.set("topics", selectedTopics.join(","));
    if (title) params.set("title", title);
    const intentMeta = intentById(nextIntent);
    if (intentMeta) params.set("topic", intentMeta.label);
    const qs = params.toString();
    router.push(qs ? `/ask?${qs}` : "/ask");
  }

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim()) {
      document.getElementById("askq")?.focus();
      return;
    }
    if (!intent) {
      setAskIntent(true);
      return;
    }
    goAsk(intent);
  }

  const visibleSuggestions = [
    ...selectedTopics,
    ...suggestions.filter((s) => !selectedTopics.includes(s)),
  ].slice(0, 8);

  const reach = useMemo(() => {
    void tick;
    return membersReachedByTopics(selectedTopics);
  }, [selectedTopics, tick]);

  return (
    <form
      id="home-ask-composer"
      className={`flex flex-col gap-3.5 rounded-[14px] border border-[#D4D3CD] bg-white shadow-[0_1px_0_rgba(0,0,0,0.04)] ${
        compact ? "p-4" : "p-[18px]"
      }`}
      onSubmit={onSubmit}
    >
      <label htmlFor="askq" className="text-[15px] font-semibold">
        Your question
      </label>
      <textarea
        id="askq"
        rows={3}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="What’s stuck — a repair, a rare part, or a bike you’re trying to identify?"
        className="resize-none rounded-md border-0 bg-transparent text-base leading-normal text-ink outline-none placeholder:text-meta focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      />

      {askIntent || intent ? (
        <div className="flex flex-col gap-2">
          <span className="text-[15px] font-semibold">What are you trying to do?</span>
          <ChipRadioGroup
            ariaLabel="Question intent"
            options={ASK_INTENT_OPTIONS}
            value={intent}
            onChange={(value) => {
              setIntent(value);
              if (value && text.trim()) goAsk(value);
            }}
            allowEmpty
          />
          {askIntent && !intent ? (
            <p className="m-0 text-[13px] text-muted-2" role="status">
              Pick Fix, Find, Value, Build, or Other before posting.
            </p>
          ) : null}
        </div>
      ) : null}

      {visibleSuggestions.length > 0 ? (
        <div className="flex flex-col gap-1.5">
          <p className="m-0 text-[12px] font-semibold text-meta">
            Expertise matches — tap to confirm or remove
          </p>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Suggested expertise">
            {visibleSuggestions.map((label) => {
              const on = selectedTopics.includes(label);
              return (
                <button
                  key={label}
                  type="button"
                  aria-pressed={on}
                  onClick={() => toggleTopic(label)}
                  className={`${chipClass(on)} gap-1`}
                >
                  {label}
                  {on ? <X className="size-3 opacity-70" aria-hidden /> : null}
                </button>
              );
            })}
          </div>
        </div>
      ) : text.trim().length >= 8 ? (
        <p className="m-0 text-[12px] text-meta">
          Keep typing — we&apos;ll suggest expertise matches as we recognize them.
        </p>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="m-0 max-w-[420px] text-[13px] leading-[1.45] text-meta" aria-live="polite">
          {reach.count > 0 && reach.topTopic ? (
            <>
              Will reach{" "}
              <strong className="font-semibold text-ink">
                {reach.count} member{reach.count === 1 ? "" : "s"}
              </strong>{" "}
              who know <strong className="font-semibold text-ink">{reach.topTopic}</strong>
            </>
          ) : selectedTopics.length || text.trim().length >= 12 ? (
            <>
              Keep adding expertise matches — we&apos;ll show who this will reach.{" "}
              <Link
                href="/market"
                className="font-semibold text-accent no-underline hover:text-accent-hover"
              >
                Browse Market
              </Link>
            </>
          ) : (
            "Type your question first. We’ll ask what you’re trying to do before posting."
          )}
        </p>
        <button
          type="submit"
          className="inline-flex h-11 items-center gap-2 rounded-[10px] border-0 bg-accent px-[22px] text-[15px] font-semibold text-white hover:bg-accent-hover"
        >
          Ask <ArrowRight className="size-4 stroke-[2.2]" aria-hidden />
        </button>
      </div>
    </form>
  );
}
