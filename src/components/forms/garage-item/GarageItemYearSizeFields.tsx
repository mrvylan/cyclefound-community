"use client";

import { garageItemField, garageItemLabel } from "./formStyles";

type Props = {
  year: string;
  onYearChange: (v: string) => void;
  yearApproximate: boolean;
  onYearApproximateChange: (v: boolean) => void;
  size: string;
  onSizeChange: (v: string) => void;
  showSize: boolean;
  hidden?: boolean;
};

/** Year (four-digit or Unknown) + optional approximate flag + size. */
export function GarageItemYearSizeFields({
  year,
  onYearChange,
  yearApproximate,
  onYearApproximateChange,
  size,
  onSizeChange,
  showSize,
  hidden = false,
}: Props) {
  if (hidden) return null;
  const label = garageItemLabel;
  const field = garageItemField;
  const unknown = /^unknown$/i.test(year.trim());
  const fourDigit = /^\d{4}$/.test(year.trim());

  return (
    <>
      <div className="flex flex-col gap-2">
        <label htmlFor="item-year" className={label}>
          Year
        </label>
        <input
          id="item-year"
          inputMode="numeric"
          value={unknown ? "" : year}
          onChange={(e) => onYearChange(e.target.value.replace(/[^\d]/g, "").slice(0, 4))}
          placeholder="e.g. 1984"
          disabled={unknown}
          className={`${field} placeholder:text-meta disabled:bg-ground`}
        />
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            aria-pressed={unknown}
            onClick={() => {
              if (unknown) {
                onYearChange("");
              } else {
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
      {showSize ? (
        <div className="flex flex-col gap-2">
          <label htmlFor="item-size" className={label}>
            Size <span className="font-normal text-muted">(optional)</span>
          </label>
          <input
            id="item-size"
            value={size}
            onChange={(e) => onSizeChange(e.target.value)}
            placeholder="e.g. 56 cm"
            className={`${field} placeholder:text-meta`}
            autoComplete="off"
          />
        </div>
      ) : null}
    </>
  );
}
