"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { EmptyState } from "@/components/EmptyState";
import { Avatar, PlaceholderPhoto } from "@/components/ui";
import {
  hydrateCommunityDirectory,
  isCommunityDirectoryReady,
} from "@/lib/community/directory-cache";
import {
  featuredGarageSecondary,
  garageCardSecondary,
  garageViewLabel,
  getMemberName,
} from "@/lib/community/memberDisplay";
import {
  listPublicGarages,
  type PublicGarage,
} from "@/lib/community/publicGarages";
import type { PublicGarageSummary } from "@/lib/community/publicLoaders";
import { isBikeItem } from "@/lib/garage/item-types";
import { subscribeStore } from "@/lib/data/local-store";

function GarageCover({ photos, label }: { photos: string[]; label: string }) {
  const [index, setIndex] = useState(0);
  const src = photos[index];
  if (!src) {
    return <PlaceholderPhoto silhouette label={label} className="h-[180px]" />;
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      key={src}
      src={src}
      alt=""
      className="h-[180px] w-full object-cover"
      onError={() => setIndex((i) => i + 1)}
    />
  );
}

function partCount(garage: PublicGarage) {
  return garage.items.filter((item) => !item.archived && !isBikeItem(item)).length;
}

function GarageMeta({
  garage,
  featured = false,
}: {
  garage: PublicGarage;
  featured?: boolean;
}) {
  const line = featured
    ? featuredGarageSecondary({
        location: garage.location,
        bikeCount: garage.bikeCount,
      })
    : garageCardSecondary({
        location: garage.location,
        bikeCount: garage.bikeCount,
        partCount: partCount(garage),
      });
  if (!line) return null;
  return <p className="m-0 truncate text-[13px] text-meta">{line}</p>;
}

export function HomeGarages({
  initialGarages = [],
  serverLoaded = false,
}: {
  initialGarages?: Array<PublicGarage | PublicGarageSummary>;
  serverLoaded?: boolean;
}) {
  const [ready, setReady] = useState(serverLoaded);
  const [garages, setGarages] = useState<PublicGarage[]>(initialGarages);

  useEffect(() => {
    let cancelled = false;
    const sync = () => {
      if (!isCommunityDirectoryReady()) {
        setReady(false);
        return;
      }
      if (cancelled) return;
      setGarages(listPublicGarages());
      setReady(true);
    };
    void (async () => {
      if (!isCommunityDirectoryReady()) {
        await hydrateCommunityDirectory();
      }
      if (!cancelled) sync();
    })();
    const unsub = subscribeStore(() => {
      if (!cancelled) sync();
    });
    return () => {
      cancelled = true;
      unsub();
    };
  }, []);

  const featured = garages[0];
  const rest = garages.slice(1);

  return (
    <section className="mx-auto max-w-[1280px] px-8 py-12">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow m-0">Founding garages</p>
          <h2 className="section-title m-0 mt-1 text-[clamp(24px,3vw,32px)]">
            Real bikes from real members
          </h2>
        </div>
        <Link
          href="/garages"
          className="inline-flex min-h-11 items-center font-semibold text-accent no-underline hover:text-accent-hover"
        >
          Browse garages
        </Link>
      </div>

      {!ready ? (
        <div
          className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-4"
          aria-busy="true"
          aria-label="Loading garages"
        >
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="h-[280px] animate-pulse rounded-[14px] border border-line bg-surface"
            />
          ))}
        </div>
      ) : !featured ? (
        <EmptyState
          title="No founding garages yet"
          description="Be the first to park a bike here. Add photos, the story, and whether you’d ever let it go."
          actionLabel="Build your garage"
          actionHref="/garage/new"
        />
      ) : (
        <div className="flex flex-col gap-6">
          <Link
            href={`/u/${featured.person.handle}/garage`}
            aria-label={garageViewLabel(featured.person)}
            className="grid overflow-hidden rounded-[16px] border border-line bg-surface text-ink no-underline hover:border-[#D4D3CD] md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]"
          >
            <div className="relative min-h-[240px] bg-ground">
              {featured.photos[0] ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={featured.photos[0]}
                  alt=""
                  className="size-full object-cover md:absolute md:inset-0"
                />
              ) : (
                <PlaceholderPhoto
                  silhouette
                  label={getMemberName(featured.person)}
                  className="h-full min-h-[240px]"
                />
              )}
            </div>
            <div className="flex flex-col justify-center gap-3 p-6">
              <p className="eyebrow m-0">Featured garage</p>
              <h3 className="section-title m-0 truncate text-[28px]">
                {getMemberName(featured.person)}
              </h3>
              <div className="flex items-center gap-2.5">
                <Avatar
                  init={featured.person.init}
                  bg={featured.person.bg}
                  size={36}
                  src={featured.person.avatarUrl}
                  label={getMemberName(featured.person)}
                />
                <GarageMeta garage={featured} featured />
              </div>
            </div>
          </Link>

          {rest.length ? (
            <div className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-4">
              {rest.map((garage) => (
                <Link
                  key={garage.key}
                  href={`/u/${garage.person.handle}/garage`}
                  aria-label={garageViewLabel(garage.person)}
                  className="flex flex-col overflow-hidden rounded-[14px] border border-line bg-surface text-ink no-underline hover:border-[#D4D3CD]"
                >
                  <GarageCover
                    photos={garage.photos}
                    label={getMemberName(garage.person)}
                  />
                  <div className="flex flex-col gap-2 p-4">
                    <div className="flex items-center gap-2.5">
                      <Avatar
                        init={garage.person.init}
                        bg={garage.person.bg}
                        size={36}
                        src={garage.person.avatarUrl}
                        label={getMemberName(garage.person)}
                      />
                      <div className="min-w-0">
                        <p className="m-0 truncate text-[15px] font-semibold">
                          {getMemberName(garage.person)}
                        </p>
                        <GarageMeta garage={garage} />
                      </div>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          ) : null}
        </div>
      )}
    </section>
  );
}
