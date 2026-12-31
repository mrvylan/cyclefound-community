"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Sparkles } from "lucide-react";
import { normalizeBrandLabel } from "./BrandAutocomplete";
import { GarageItemIdentityFields } from "./garage-item/GarageItemIdentityFields";
import { GarageItemYearSizeFields } from "./garage-item/GarageItemYearSizeFields";
import {
  BikeComponentsEditor,
  bikeComponentsForSave,
} from "./BikeComponentsEditor";
import { PhotoPicker } from "./PhotoPicker";
import { useAuth } from "@/components/auth/AuthProvider";
import { saveIdentifyAskStash } from "@/lib/auth/drafts";
import type { BikeComponent } from "@/lib/garage/bike-components";
import {
  componentHasDetails,
  mergeComponentsWithTemplate,
  normalizeBikeComponents,
  parseComponentsBlurb,
} from "@/lib/garage/bike-components";
import { ITEM_CATEGORIES, type ItemCategory, normalizeItemCategory } from "@/lib/data/categories";
import {
  getCommunityGarageItem,
  getMarketplaceItem,
  hydrateCommunityDirectory,
  upsertCommunityGarageItem,
} from "@/lib/community/directory-cache";
import {
  canManageGarageItem,
  getItemLocal,
  getItemPhotoUrls,
  getItemPrivateMeta,
  getSessionHandle,
  isMarketplaceListingItem,
  subscribeStore,
  updateGarageItem,
} from "@/lib/data/local-store";
import type { ItemStatus } from "@/lib/data/seed";
import { updateRemoteGarageItem } from "@/lib/garage/garageRemote";
import { readCfPayload } from "@/lib/garage/garageMap";
import { updateRemoteMarketplaceListing } from "@/lib/marketplace/listingRemote";
import { isListingUuid } from "@/lib/messaging";
import { createClient } from "@/lib/supabase/client";
import {
  DISCIPLINES,
  type Discipline,
  normalizeDiscipline,
} from "@/lib/garage/disciplines";
import { identifyGarageItemFromPhotos } from "@/lib/garage/identifyClient";
import {
  clampItemDescription,
  composeItemTitle,
  descriptionPriceMismatch,
  ITEM_DESCRIPTION_MAX,
  parseYearInput,
  yearFormFromStored,
} from "@/lib/garage/itemFields";
import {
  CONDITION_HELP,
  CONDITIONS,
  mapAiCondition,
  type FormCondition,
} from "@/lib/garage/mapAiCategory";

const STATUSES: ItemStatus[] = [
  "Not for sale",
  "Open to offers",
  "For sale",
  "Trade only",
];

export function ItemEditForm({ itemId }: { itemId: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { ready: authReady, profile } = useAuth();
  const [ready, setReady] = useState(false);
  const [missing, setMissing] = useState(false);
  const [forbidden, setForbidden] = useState(false);

  const [photos, setPhotos] = useState<string[]>([]);
  const [manufacturer, setManufacturer] = useState("");
  const [modelName, setModelName] = useState("");
  const [identityUnsure, setIdentityUnsure] = useState(false);
  const [category, setCategory] = useState<ItemCategory | "">("");
  const [discipline, setDiscipline] = useState<Discipline | "">("");
  const [year, setYear] = useState("");
  const [yearApproximate, setYearApproximate] = useState(false);
  const [size, setSize] = useState("");
  const [condition, setCondition] = useState<FormCondition | "">("");
  const [status, setStatus] = useState<ItemStatus>("Not for sale");
  const [askingPrice, setAskingPrice] = useState("");
  const [description, setDescription] = useState("");
  const [notes, setNotes] = useState("");
  const [provenance, setProvenance] = useState("");
  const [bikeComponents, setBikeComponents] = useState<BikeComponent[]>([]);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [identifying, setIdentifying] = useState(false);
  const [identifyError, setIdentifyError] = useState("");
  const [aiApplied, setAiApplied] = useState(false);
  /** Soft AI hints — never auto-applied; owner confirms. */
  const [aiDisciplineHint, setAiDisciplineHint] = useState<Discipline | "">("");
  const [aiConditionHint, setAiConditionHint] = useState<FormCondition | "">("");

  const showPrice = status === "For sale" || status === "Open to offers";
  const showSize = category === "Complete bikes" || category === "Framesets";
  const showComponents = category === "Complete bikes" || category === "Framesets";
  const showDiscipline =
    category === "Complete bikes" || category === "Framesets" || category === "Wheels";
  const generatedTitle = composeItemTitle({
    year: year.trim() || "Unknown",
    yearApproximate,
    manufacturer: identityUnsure && !manufacturer.trim() ? "Unknown" : manufacturer,
    modelName: identityUnsure && !modelName.trim() ? "Unknown" : modelName,
  });
  const sessionHandle = getSessionHandle();
  const canIdentify = photos.length > 0 && !identifying;

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const item = getItemLocal(itemId);
      if (!item) {
        setMissing(true);
        setReady(true);
        return;
      }
      const me = getSessionHandle();
      if (!canManageGarageItem(item, me, profile?.id)) {
        setForbidden(true);
        setReady(true);
        return;
      }
      setManufacturer(item.manufacturer || "");
      setModelName(item.modelName || "");
      setIdentityUnsure(
        /^unknown$/i.test(item.manufacturer || "") ||
          /^unknown$/i.test(item.modelName || ""),
      );
      setCategory(normalizeItemCategory(item.catShort));
      const parsedYear = yearFormFromStored(item.year);
      setYear(parsedYear.year);
      setYearApproximate(parsedYear.approximate || Boolean(item.yearApproximate));
      setSize(item.size || "");
      const d =
        normalizeDiscipline(item.discipline) ||
        (item.discipline && (DISCIPLINES as readonly string[]).includes(item.discipline)
          ? (item.discipline as Discipline)
          : "");
      setDiscipline(d || "");
      if ((CONDITIONS as readonly string[]).includes(item.cond)) {
        setCondition(item.cond as FormCondition);
      } else {
        setCondition("");
      }
      const statusFromUrl = searchParams.get("status");
      const nextStatus =
        statusFromUrl && (STATUSES as readonly string[]).includes(statusFromUrl)
          ? (statusFromUrl as ItemStatus)
          : item.status;
      setStatus(nextStatus);
      setAskingPrice(item.ask === "—" ? "" : item.ask);
      setDescription(item.description || "");
      setBikeComponents(item.bikeComponents || []);
      setPhotos(getItemPhotoUrls(item));
      const remote = getCommunityGarageItem(itemId);
      const meta = getItemPrivateMeta(itemId);
      let notesValue = remote?.notes || meta.notes;
      let provenanceValue = remote?.provenance || meta.provenance;
      if (isListingUuid(itemId)) {
        try {
          const supabase = createClient();
          const { data } = await supabase
            .from("garage_bikes")
            .select("notes, ai_identification")
            .eq("id", itemId)
            .maybeSingle();
          if (data) {
            const cf = readCfPayload(data as Record<string, unknown>);
            notesValue = String(data.notes || notesValue || "");
            provenanceValue = String(cf?.provenance || provenanceValue || "");
          }
        } catch {
          /* keep cached meta */
        }
      }
      if (cancelled) return;
      setNotes(notesValue);
      setProvenance(provenanceValue);
      setMissing(false);
      setForbidden(false);
      setReady(true);
    }
    void load();
    const unsub = subscribeStore(() => {
      void load();
    });
    return () => {
      cancelled = true;
      unsub();
    };
  }, [itemId, searchParams, profile?.id]);

  const field =
    "h-12 w-full rounded-[10px] border border-[#D4D3CD] bg-white px-3.5 text-[16px] text-ink outline-none focus:border-accent focus-visible:ring-2 focus-visible:ring-accent/30";
  const selectField =
    "cf-select h-12 w-full rounded-[10px] border border-[#D4D3CD] bg-white pl-3.5 text-[16px] text-ink outline-none focus:border-accent focus-visible:ring-2 focus-visible:ring-accent/30";
  const label = "text-[14px] font-semibold";
  const textarea =
    "w-full rounded-[10px] border border-[#D4D3CD] bg-white px-3.5 py-3 text-[16px] leading-[1.5] outline-none focus:border-accent focus-visible:ring-2 focus-visible:ring-accent/30";

  function startIdentifyQuestion() {
    if (!photos.length) {
      setError("Add a photo first so the community can help identify this.");
      return;
    }
    try {
      saveIdentifyAskStash({
        photos: photos.slice(0, 4),
        title: "Help me identify this bike",
        body: "I’m not sure of the make and model. Photos are attached — can anyone identify this?",
        intent: "find",
        tags: ["identification"],
      });
    } catch {
      setError("Could not carry the photo into a question. Try a smaller image.");
      return;
    }
    router.push("/ask?identify=1");
  }

  async function runIdentify() {
    setIdentifyError("");
    setAiApplied(false);
    if (!photos.length) {
      setIdentifyError("Add a photo first.");
      return;
    }
    setIdentifying(true);
    try {
      const result = await identifyGarageItemFromPhotos(photos);
      const s = result.suggestion;
      if (s.manufacturer) setManufacturer(normalizeBrandLabel(s.manufacturer));
      if (s.model) setModelName(s.model);
      if (ITEM_CATEGORIES.includes(s.category as ItemCategory)) {
        setCategory(s.category as ItemCategory);
      }
      if (s.year && s.year !== "Unknown") {
        setYear(s.year.replace(/[^\d]/g, "").slice(0, 4) || s.year);
        setYearApproximate(false);
      } else if (s.year === "Unknown") {
        setYear("Unknown");
        setYearApproximate(false);
      }
      // Never auto-select discipline or condition — offer confirmable hints only.
      const mappedCondition =
        mapAiCondition(s.condition) ||
        ((CONDITIONS as readonly string[]).includes(s.condition)
          ? (s.condition as FormCondition)
          : "");
      if (mappedCondition && mappedCondition !== condition) {
        setAiConditionHint(mappedCondition);
      } else {
        setAiConditionHint("");
      }
      const inferred = normalizeDiscipline(
        [s.description, s.title, s.manufacturer, s.model, s.category]
          .filter(Boolean)
          .join(" "),
      );
      if (inferred && inferred !== "Other" && inferred !== discipline) {
        setAiDisciplineHint(inferred);
      } else {
        setAiDisciplineHint("");
      }
      const nextDesc = clampItemDescription(s.description || "");
      if (nextDesc) setDescription((cur) => cur || nextDesc);
      const fromList = normalizeBikeComponents(s.componentList);
      const fromBlurb =
        fromList.length === 0 && s.components
          ? parseComponentsBlurb(s.components)
          : [];
      const nextComponents = fromList.length ? fromList : fromBlurb;
      if (nextComponents.length) {
        setBikeComponents((cur) => {
          const hasOwnerEdits = cur.some(componentHasDetails);
          const merged = hasOwnerEdits
            ? [
                ...cur,
                ...nextComponents.filter(
                  (n) => !cur.some((c) => c.slot === n.slot && componentHasDetails(c)),
                ),
              ]
            : nextComponents;
          return mergeComponentsWithTemplate(merged, {
            discipline: discipline || null,
            category,
          });
        });
      }
      setAiApplied(true);
    } catch (err) {
      setIdentifyError(err instanceof Error ? err.message : "Identify failed.");
    } finally {
      setIdentifying(false);
    }
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!identityUnsure && (!manufacturer.trim() || !modelName.trim())) {
      setError("Add the make and model, or choose I’m not sure.");
      return;
    }
    if (!category) {
      setError("Choose a category.");
      return;
    }
    const yearCheck = parseYearInput(year.trim() || "Unknown");
    if (!yearCheck.ok) {
      setError(yearCheck.error || "Year must be a four-digit number, or Unknown.");
      return;
    }
    if (!condition) {
      setError("Choose a condition.");
      return;
    }
    if (showPrice && !photos.length) {
      setError(`Add at least one photo to list ${status}.`);
      return;
    }
    if (showPrice && !askingPrice.trim()) {
      setError(
        status === "For sale"
          ? "Add an asking price to list For sale."
          : "Add an asking price (or a starting ask) for Open to offers.",
      );
      return;
    }
    if (description.length > ITEM_DESCRIPTION_MAX) {
      setError(`Description must be ${ITEM_DESCRIPTION_MAX} characters or fewer.`);
      return;
    }
    const priceClash =
      showPrice && askingPrice.trim()
        ? descriptionPriceMismatch(description, askingPrice)
        : null;
    if (priceClash != null) {
      setError(
        `Description mentions $${priceClash.toLocaleString("en-US")} but Asking is different — keep the price only in Asking, or match the amounts.`,
      );
      return;
    }
    setError("");
    setSaving(true);
    const brand = normalizeBrandLabel(
      manufacturer.trim() || (identityUnsure ? "Unknown" : ""),
    );
    const model = modelName.trim() || (identityUnsure ? "Unknown" : "");
    const payload = {
      title: composeItemTitle({
        year: yearCheck.year,
        yearApproximate: yearCheck.unknown ? false : yearApproximate,
        manufacturer: brand,
        modelName: model,
      }),
      category,
      year: yearCheck.year,
      yearApproximate: yearCheck.unknown ? false : yearApproximate,
      size: showSize ? size.trim() : "",
      discipline: showDiscipline && discipline ? discipline : "",
      manufacturer: brand,
      modelName: model,
      condition,
      status,
      askingPrice: showPrice ? askingPrice : "",
      description: clampItemDescription(description),
      notes,
      provenance,
      photos,
      bikeComponents: showComponents ? bikeComponentsForSave(bikeComponents) : [],
    };
    try {
      const existing = getItemLocal(itemId);
      const marketplace =
        Boolean(getMarketplaceItem(itemId)) ||
        (existing ? isMarketplaceListingItem(existing) : false);
      const communityGarage = Boolean(getCommunityGarageItem(itemId));

      if (marketplace) {
        const listingId =
          getMarketplaceItem(itemId)?.listingId ||
          (existing as { listingId?: string } | undefined)?.listingId ||
          itemId;
        await updateRemoteMarketplaceListing(listingId, payload);
        await hydrateCommunityDirectory({ force: true }).catch(() => undefined);
        const handle =
          getMarketplaceItem(listingId)?.ownerHandle ||
          existing?.ownerHandle ||
          sessionHandle;
        router.push(handle ? `/u/${handle}/garage` : `/i/${listingId}`);
        return;
      }

      if (communityGarage || isListingUuid(itemId)) {
        const updated = await updateRemoteGarageItem(itemId, payload);
        upsertCommunityGarageItem(updated);
        router.push(
          updated.ownerHandle
            ? `/u/${updated.ownerHandle}/garage`
            : `/i/${itemId}`,
        );
        return;
      }

      const updated = updateGarageItem(itemId, {
        ...payload,
        ownerEstValue: "",
        photoDataUrls: photos,
        modelName: payload.modelName,
        yearApproximate: payload.yearApproximate,
      });
      const handle = updated?.ownerHandle || sessionHandle;
      router.push(handle ? `/u/${handle}/garage` : `/i/${itemId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save changes.");
    } finally {
      setSaving(false);
    }
  }

  if (!ready || !authReady) {
    return (
      <div className="mx-auto max-w-[920px] px-5 py-16 text-[15px] text-muted sm:px-8">
        Loading item…
      </div>
    );
  }

  if (missing) {
    return (
      <div className="mx-auto max-w-[920px] px-5 py-16 sm:px-8">
        <h1 className="section-title m-0 text-[36px]">Item not found</h1>
        <p className="mt-2 text-[15px] text-muted-2">It may have been deleted.</p>
        <Link href="/" className="mt-4 inline-flex font-semibold text-accent">
          Back home
        </Link>
      </div>
    );
  }

  if (forbidden) {
    return (
      <div className="mx-auto max-w-[920px] px-5 py-16 sm:px-8">
        <h1 className="section-title m-0 text-[36px]">Can&apos;t edit this item</h1>
        <p className="mt-2 text-[15px] text-muted-2">
          Only the owner can edit garage items.
        </p>
        <Link href={`/i/${itemId}`} className="mt-4 inline-flex font-semibold text-accent">
          View item
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[920px] px-5 py-8 pb-8 sm:px-8">
      <div className="mb-8">
        <p className="eyebrow m-0">
          {getMarketplaceItem(itemId) ? "Your Market listing" : "Your garage"}
        </p>
        <h1 className="section-title m-0 text-[clamp(32px,6vw,48px)]">Edit item</h1>
        <p className="mt-2 m-0 max-w-[40rem] text-[15px] leading-[1.5] text-muted-2">
          {getMarketplaceItem(itemId)
            ? "Update details or availability. Saving writes directly to your Market listing."
            : "Update photos, details, or availability. Changes stay in your garage."}
        </p>
      </div>

      <form onSubmit={onSubmit} className="flex flex-col gap-10">
        <section className="flex flex-col gap-4">
          <h2 className="section-title m-0 text-[20px]">Photos</h2>
          <div className="rounded-[14px] border border-line bg-surface p-4">
            <PhotoPicker photos={photos} onChange={setPhotos} max={8} reorder />
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={!canIdentify}
              title={!photos.length ? "Add a photo first" : undefined}
              onClick={() => void runIdentify()}
              className="inline-flex h-11 items-center gap-2 rounded-[10px] border border-accent-soft-border bg-accent-soft px-4 text-[14px] font-semibold text-accent-hover hover:bg-[#e4edd9] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Sparkles className="size-4" aria-hidden />
              {identifying ? "Reading photos…" : "Fill details from photos"}
            </button>
            {!photos.length ? (
              <p className="m-0 text-[13px] text-muted-2">Add a photo first</p>
            ) : aiApplied ? (
              <p className="m-0 text-[13px] text-muted-2">Suggested fields updated.</p>
            ) : null}
          </div>
          {identifyError ? (
            <p className="m-0 text-[13px] font-medium text-[#9B2C2C]" role="alert">
              {identifyError}
            </p>
          ) : null}
        </section>

        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <GarageItemIdentityFields
            manufacturer={manufacturer}
            onManufacturerChange={setManufacturer}
            modelName={modelName}
            onModelNameChange={setModelName}
            generatedTitle={generatedTitle}
            identityUnsure={identityUnsure}
            onIdentityUnsureChange={setIdentityUnsure}
            onHelpIdentify={startIdentifyQuestion}
            helpIdentifyDisabled={!photos.length}
          />
          <div className="flex flex-col gap-2 sm:col-span-2">
            <fieldset className="m-0 border-0 p-0">
              <legend className={label}>Category</legend>
              <div
                role="radiogroup"
                aria-label="Category"
                className="mt-2 flex flex-wrap gap-2"
              >
                {ITEM_CATEGORIES.map((c) => {
                  const on = category === c;
                  return (
                    <label
                      key={c}
                      className={`inline-flex min-h-10 cursor-pointer items-center rounded-full border px-3.5 text-[13px] font-medium ${
                        on
                          ? "border-ink bg-ink text-white"
                          : "border-[#D4D3CD] bg-white text-ink hover:border-ink"
                      }`}
                    >
                      <input
                        type="radio"
                        name="category"
                        value={c}
                        checked={on}
                        onChange={() => setCategory(c)}
                        className="sr-only"
                      />
                      {c}
                    </label>
                  );
                })}
              </div>
            </fieldset>
          </div>
          {showDiscipline ? (
            <div className="flex flex-col gap-2 sm:col-span-2">
              <fieldset className="m-0 border-0 p-0">
                <legend className={label}>
                  Discipline <span className="font-normal text-muted">(optional)</span>
                </legend>
                <p className="mt-1 mb-2 m-0 text-[13px] text-muted-2">
                  Choose how this bike rides — nothing is selected until you pick one.
                  Tap again to clear.
                </p>
                {aiDisciplineHint && discipline !== aiDisciplineHint ? (
                  <div className="mb-2 flex flex-wrap items-center gap-2 rounded-[12px] border border-accent-soft-border bg-accent-soft px-3 py-2.5">
                    <p className="m-0 flex-1 text-[13px] text-ink">
                      Photos suggest <strong>{aiDisciplineHint}</strong> — confirm if that
                      looks right.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setDiscipline(aiDisciplineHint);
                        setAiDisciplineHint("");
                      }}
                      className="inline-flex h-9 items-center rounded-[8px] bg-accent px-3 text-[13px] font-semibold text-white hover:bg-accent-hover"
                    >
                      Use {aiDisciplineHint}
                    </button>
                    <button
                      type="button"
                      onClick={() => setAiDisciplineHint("")}
                      className="inline-flex h-9 items-center rounded-[8px] px-2 text-[13px] font-semibold text-muted-2 hover:text-ink"
                    >
                      Dismiss
                    </button>
                  </div>
                ) : null}
                <div role="group" aria-label="Discipline" className="flex flex-wrap gap-2">
                  {DISCIPLINES.map((d) => {
                    const on = discipline === d;
                    return (
                      <button
                        key={d}
                        type="button"
                        aria-pressed={on}
                        onClick={() =>
                          setDiscipline((cur) => {
                            const next = cur === d ? "" : d;
                            if (next === aiDisciplineHint) setAiDisciplineHint("");
                            return next;
                          })
                        }
                        className={`inline-flex min-h-10 items-center rounded-full border px-3.5 text-[13px] font-medium ${
                          on
                            ? "border-ink bg-ink text-white"
                            : "border-[#D4D3CD] bg-white text-ink hover:border-ink"
                        }`}
                      >
                        {d}
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            </div>
          ) : null}
          <GarageItemYearSizeFields
            year={year}
            onYearChange={setYear}
            yearApproximate={yearApproximate}
            onYearApproximateChange={setYearApproximate}
            size={size}
            onSizeChange={setSize}
            showSize={showSize}
          />
          <div className="flex flex-col gap-2 sm:col-span-2">
            <label htmlFor="edit-cond" className={label}>
              Condition
            </label>
            {aiConditionHint && !condition ? (
              <div className="flex flex-wrap items-center gap-2 rounded-[12px] border border-accent-soft-border bg-accent-soft px-3 py-2.5">
                <p className="m-0 flex-1 text-[13px] text-ink">
                  Photos suggest <strong>{aiConditionHint}</strong> — confirm if that
                  matches what you see.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setCondition(aiConditionHint);
                    setAiConditionHint("");
                  }}
                  className="inline-flex h-9 items-center rounded-[8px] bg-accent px-3 text-[13px] font-semibold text-white hover:bg-accent-hover"
                >
                  Use {aiConditionHint}
                </button>
                <button
                  type="button"
                  onClick={() => setAiConditionHint("")}
                  className="inline-flex h-9 items-center rounded-[8px] px-2 text-[13px] font-semibold text-muted-2 hover:text-ink"
                >
                  Dismiss
                </button>
              </div>
            ) : null}
            <select
              id="edit-cond"
              value={condition}
              required
              onChange={(e) => {
                const next = (e.target.value || "") as FormCondition | "";
                setCondition(next);
                if (next) setAiConditionHint("");
              }}
              className={selectField}
            >
              <option value="">Select condition</option>
              {CONDITIONS.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            {condition ? (
              <p className="m-0 text-[13px] text-muted-2">{CONDITION_HELP[condition]}</p>
            ) : (
              <p className="m-0 text-[13px] text-muted-2">
                Required — pick the level that best matches how you’d describe it to a buyer.
              </p>
            )}
          </div>
        </section>

        {showComponents ? (
          <section className="flex flex-col gap-4">
            <BikeComponentsEditor
              value={bikeComponents}
              onChange={setBikeComponents}
              discipline={discipline}
              category={category}
            />
          </section>
        ) : null}

        <section className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <label htmlFor="edit-description" className={label}>
              Story
            </label>
            <textarea
              id="edit-description"
              rows={6}
              value={description}
              maxLength={Math.max(ITEM_DESCRIPTION_MAX, description.length)}
              onChange={(e) => setDescription(e.target.value)}
              className={textarea}
            />
            <p className="m-0 text-right font-mono text-[12px] tabular-nums text-meta">
              {description.length}/{ITEM_DESCRIPTION_MAX}
            </p>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-2">
              <label htmlFor="edit-notes" className={label}>
                Private notes{" "}
                <span className="font-normal text-muted">(only you)</span>
              </label>
              <textarea
                id="edit-notes"
                rows={4}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className={textarea}
              />
            </div>
            <div className="flex flex-col gap-2">
              <label htmlFor="edit-prov" className={label}>
                Where it came from{" "}
                <span className="font-normal text-muted">(optional)</span>
              </label>
              <textarea
                id="edit-prov"
                rows={4}
                value={provenance}
                onChange={(e) => setProvenance(e.target.value)}
                className={textarea}
              />
            </div>
          </div>
        </section>

        <section className="flex flex-col gap-4 rounded-[14px] border border-line bg-surface p-5">
          <h2 className="m-0 text-[15px] font-bold">Availability</h2>
          <div className="grid grid-cols-2 gap-2 xl:grid-cols-4">
            {STATUSES.map((s) => (
              <label
                key={s}
                className={`flex min-h-12 cursor-pointer items-center justify-center rounded-[10px] border px-3 text-center text-[13px] font-medium ${
                  status === s
                    ? "border-ink bg-ink text-white"
                    : "border-[#D4D3CD] bg-white text-ink hover:border-ink"
                }`}
              >
                <input
                  type="radio"
                  name="status"
                  value={s}
                  checked={status === s}
                  onChange={() => setStatus(s)}
                  className="sr-only"
                />
                {s}
              </label>
            ))}
          </div>
          {showPrice ? (
            <div className="flex max-w-xs flex-col gap-2">
              <label htmlFor="edit-ask" className={label}>
                Asking price <span className="font-normal text-muted">(required)</span>
              </label>
              <input
                id="edit-ask"
                value={askingPrice}
                onChange={(e) => setAskingPrice(e.target.value)}
                required
                className={field}
              />
              {!photos.length ? (
                <p className="m-0 text-[13px] text-[#9B2C2C]">
                  Add at least one photo to list {status}.
                </p>
              ) : null}
              {descriptionPriceMismatch(description, askingPrice) != null ? (
                <p className="m-0 text-[13px] text-[#9B2C2C]">
                  Description quotes a different dollar amount — keep price only in Asking.
                </p>
              ) : (
                <p className="m-0 text-[12px] text-meta">
                  Keep the price here, not in the description. Photo + asking price required
                  for {status}.
                </p>
              )}
            </div>
          ) : null}
        </section>

        {error ? (
          <p className="m-0 text-[14px] font-medium text-[#9B2C2C]" role="alert">
            {error}
          </p>
        ) : null}

        <div className="flex flex-wrap items-center gap-3 border-t border-line-soft pt-5">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex h-12 min-w-[160px] items-center justify-center rounded-[10px] bg-accent px-6 text-[16px] font-semibold text-white hover:bg-accent-hover disabled:opacity-60"
          >
            {saving ? "Saving…" : "Save changes"}
          </button>
          <Link
            href={sessionHandle ? `/u/${sessionHandle}/garage` : `/i/${itemId}`}
            className="inline-flex h-12 items-center px-2 text-[14px] font-semibold text-muted-2 no-underline hover:text-ink"
          >
            Cancel
          </Link>
        </div>
      </form>
    </div>
  );
}
