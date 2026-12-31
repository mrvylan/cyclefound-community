"use client";

import {
  sizeLabelForPartType,
  sizePlaceholderForPartType,
  type PartType,
} from "@/lib/garage/part-types";
import { garageItemField, garageItemLabel } from "./formStyles";

export type PartCompatibility = {
  speeds: string;
  mount: string;
  axle: string;
};

type Props = {
  partType: PartType | "";
  year: string;
  onYearChange: (v: string) => void;
  yearApproximate: boolean;
  onYearApproximateChange: (v: boolean) => void;
  sizeSpec: string;
  onSizeSpecChange: (v: string) => void;
  compatibility: PartCompatibility;
  onCompatibilityChange: (v: PartCompatibility) => void;
  hidden?: boolean;
};

/** Year + dynamic size/spec + optional compatibility row for parts. */
export function GarageItemPartSpecFields({
  partType,
  year,
  onYearChange,
  yearApproximate,
  onYearApproximateChange,
  sizeSpec,
  onSizeSpecChange,
  compatibility,
  onCompatibilityChange,
  hidden = false,
}: Props) {
  if (hidden) return null;
  const label = garageItemLabel;
  const field = garageItemField;
  const sizeLabel = sizeLabelForPartType(partType);
  const unknown = /^unknown$/i.test(year.trim());
  const fourDigit = /^\d{4}$/.test(year.trim());

  return (
    <>
      <div className="flex flex-col gap-2">
        <label htmlFor="part-year" className={label}>
          Year
        </label>
        <input
          id="part-year"
          value={unknown ? "" : year}
          onChange={(e) => onYearChange(e.target.value.replace(/[^\d]/g, "").slice(0, 4))}
          placeholder="e.g. 2019"
          inputMode="numeric"
          autoComplete="off"
          disabled={unknown}
          className={`${field} placeholder:text-meta disabled:bg-ground`}
        />
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            aria-pressed={unknown}
            onClick={() => {
              if (unknown) onYearChange("");
              else {
                onYearChange("Unknown");
                onYearApproximateChange(false);
              }
            }}
            className={`inline-flex min-h-10 items-center rounded-full border px-3.5 text-[13px] font-medium ${
              unknown
                ? "border-ink bg-ink text-white"
                : "border-[#D4D3CD] bg-white text-ink hover:border-ink"
            }`}
          >
            Unknown
          </button>
          <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 text-[13px] text-ink">
            <input
              type="checkbox"
              checked={yearApproximate && fourDigit}
              disabled={!fourDigit}
              onChange={(e) => onYearApproximateChange(e.target.checked)}
              className="size-4 accent-accent"
            />
            Approximate
          </label>
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <label htmlFor="part-size-spec" className={label}>
          {sizeLabel} <span className="font-normal text-muted">(optional)</span>
        </label>
        <input
          id="part-size-spec"
          value={sizeSpec}
          onChange={(e) => onSizeSpecChange(e.target.value)}
          placeholder={sizePlaceholderForPartType(partType)}
          autoComplete="off"
          className={`${field} placeholder:text-meta`}
        />
      </div>
      <div className="flex flex-col gap-2 sm:col-span-2">
        <p className={`${label} m-0`}>
          Compatibility <span className="font-normal text-muted">(optional)</span>
        </p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="part-speeds" className="text-[12px] font-medium text-muted-2">
              Speeds
            </label>
            <input
              id="part-speeds"
              value={compatibility.speeds}
              onChange={(e) =>
                onCompatibilityChange({ ...compatibility, speeds: e.target.value })
              }
              placeholder="e.g. 11-speed"
              className={`${field} placeholder:text-meta`}
              autoComplete="off"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="part-mount" className="text-[12px] font-medium text-muted-2">
              Standard / mount
            </label>
            <input
              id="part-mount"
              value={compatibility.mount}
              onChange={(e) =>
                onCompatibilityChange({ ...compatibility, mount: e.target.value })
              }
              placeholder="e.g. Flat mount"
              className={`${field} placeholder:text-meta`}
              autoComplete="off"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="part-axle" className="text-[12px] font-medium text-muted-2">
              Axle
            </label>
            <input
              id="part-axle"
              value={compatibility.axle}
              onChange={(e) =>
                onCompatibilityChange({ ...compatibility, axle: e.target.value })
              }
              placeholder="e.g. 12×142"
              className={`${field} placeholder:text-meta`}
              autoComplete="off"
            />
          </div>
        </div>
      </div>
    </>
  );
}
