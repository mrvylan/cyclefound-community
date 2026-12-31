"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useAuth } from "@/components/auth/AuthProvider";
import {
  hydrateCommunityDirectory,
  isCommunityDirectoryReady,
} from "@/lib/community/directory-cache";
import { listPublicGarages } from "@/lib/community/publicGarages";
import { subscribeStore } from "@/lib/data/local-store";

function heroPhotos() {
  const photos: string[] = [];
  for (const garage of listPublicGarages()) {
    for (const src of garage.photos) {
      if (!photos.includes(src)) photos.push(src);
      if (photos.length >= 3) return photos;
    }
  }
  return photos;
}

export function HomeHero({ initialPhotos = [] }: { initialPhotos?: string[] }) {
  const { user, profile } = useAuth();
  const signedIn = Boolean(user && profile);
  const [photos, setPhotos] = useState<string[]>(initialPhotos);
  const buildHref = signedIn
    ? "/garage/new"
    : "/auth?mode=join&next=/garage/new";

  useEffect(() => {
    let cancelled = false;
    const sync = () => {
      if (!isCommunityDirectoryReady() || cancelled) return;
      setPhotos(heroPhotos());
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

  return (
    <section className="border-b border-line">
      <div className="mx-auto flex max-w-[1280px] flex-wrap items-stretch gap-10 px-8 py-14 pb-12">
        <div className="flex min-w-0 flex-[999_1_520px] flex-col gap-5">
          <p className="eyebrow m-0">Ask · Share · Ride</p>
          <h1 className="hero-display m-0 max-w-[14ch] text-[clamp(40px,8vw,72px)]">
            Every bike has a story.
            <br />
            <span className="text-accent">Park yours here.</span>
          </h1>
          <p className="m-0 max-w-[620px] text-[19px] leading-[1.55] text-muted-2">
            Show your collection, track down rare parts, and get help from
            people who own and work on the same bikes.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link
              href={buildHref}
              className="inline-flex h-11 items-center rounded-[10px] bg-accent px-5 text-[15px] font-semibold text-white no-underline hover:bg-accent-hover hover:text-white"
            >
              Build your garage
            </Link>
            <Link
              href="/garages"
              className="inline-flex h-11 items-center rounded-[10px] border border-line bg-white px-5 text-[15px] font-semibold text-ink no-underline hover:bg-ground"
            >
              Browse garages
            </Link>
          </div>
        </div>

        <div className="grid min-w-0 flex-[1_1_320px] grid-cols-2 gap-3">
          {photos.length ? (
            photos.map((src, i) => (
              <div
                key={src}
                className={`overflow-hidden rounded-[14px] border border-line bg-ground ${
                  i === 0 ? "col-span-2 h-[220px]" : "h-[140px]"
                }`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={src} alt="" className="size-full object-cover" />
              </div>
            ))
          ) : (
            <div
              className="col-span-2 h-[280px] animate-pulse rounded-[14px] border border-line bg-ground"
              aria-hidden
            />
          )}
        </div>
      </div>
    </section>
  );
}
