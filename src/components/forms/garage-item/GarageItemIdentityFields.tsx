"use client";

import { BrandAutocomplete } from "@/components/forms/BrandAutocomplete";
import { garageItemField, garageItemLabel } from "./formStyles";

type Props = {
  manufacturer: string;
  onManufacturerChange: (v: string) => void;
  modelName: string;
  onModelNameChange: (v: string) => void;
  modelPlaceholder?: string;
  generatedTitle?: string;
  identityUnsure: boolean;
  onIdentityUnsureChange: (v: boolean) => void;
  onHelpIdentify?: () => void;
  helpIdentifyDisabled?: boolean;
  hidden?: boolean;
};

/** Make / model — titles are generated from year + make + model. */
export function GarageItemIdentityFields({
  manufacturer,
  onManufacturerChange,
  modelName,
  onModelNameChange,
  modelPlaceholder = "e.g. Super",
  generatedTitle,
  identityUnsure,
  onIdentityUnsureChange,
  onHelpIdentify,
  helpIdentifyDisabled = false,
  hidden = false,
}: Props) {
  if (hidden) return null;
  const label = garageItemLabel;
  const field = garageItemField;

  return (
    <>
      <div className="flex flex-col gap-2">
        <label htmlFor="item-brand" className={label}>
          Make
        </label>
        <BrandAutocomplete
          id="item-brand"
          value={manufacturer}
          onChange={onManufacturerChange}
          className={`${field} placeholder:text-meta`}
        />
      </div>
      <div className="flex flex-col gap-2">
        <label htmlFor="item-model" className={label}>
          Model
        </label>
        <input
          id="item-model"
          value={modelName}
          onChange={(e) => onModelNameChange(e.target.value)}
          placeholder={modelPlaceholder}
          className={`${field} placeholder:text-meta`}
          autoComplete="off"
        />
      </div>
      <div className="flex flex-col gap-2 sm:col-span-2">
        <label className="inline-flex min-h-11 cursor-pointer items-center gap-2.5 text-[14px] text-ink">
          <input
            type="checkbox"
            checked={identityUnsure}
            onChange={(e) => onIdentityUnsureChange(e.target.checked)}
            className="size-4 accent-accent"
          />
          I&apos;m not sure of the make or model
        </label>
        {identityUnsure ? (
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={helpIdentifyDisabled}
              onClick={onHelpIdentify}
              className="inline-flex h-11 items-center rounded-[10px] border border-accent-soft-border bg-accent-soft px-4 text-[14px] font-semibold text-accent-hover hover:bg-[#e4edd9] disabled:cursor-not-allowed disabled:opacity-50"
            >
              Help me identify this
            </button>
            <p className="m-0 text-[13px] text-muted-2">
              Starts a community question with this item&apos;s photo.
            </p>
          </div>
        ) : null}
        {generatedTitle ? (
          <p className="m-0 text-[13px] text-muted-2">
            Listing title:{" "}
            <span className="font-semibold text-ink">{generatedTitle}</span>
          </p>
        ) : null}
      </div>
    </>
  );
}
