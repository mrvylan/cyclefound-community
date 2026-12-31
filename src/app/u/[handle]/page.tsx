import { Suspense } from "react";
import { notFound, permanentRedirect } from "next/navigation";
import { ProfilePageClient } from "@/components/profile/ProfilePageClient";
import { resolveHandleRedirect } from "@/lib/community/handleService";
import {
  profileIsPubliclyVisible,
  serviceClient,
} from "@/lib/community/demoVisibility";
import {
  loadPublicGarageForHandle,
  loadPublicProfile,
} from "@/lib/community/publicLoaders";
import { getMemberName } from "@/lib/community/memberDisplay";
import { isValidMemberHandle } from "@/lib/data/handles";
import { createClient } from "@supabase/supabase-js";
import { pageMetadata } from "@/lib/seo/site";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ handle: string }>;
}) {
  const { handle: raw } = await params;
  const handle = String(raw || "").trim().toLowerCase();
  const admin = serviceClient();
  if (admin && isValidMemberHandle(handle)) {
    const visible = await profileIsPubliclyVisible(admin, { handle });
    if (!visible) {
      const { data } = await admin
        .from("profiles")
        .select("id")
        .ilike("handle", handle)
        .maybeSingle();
      if (data?.id) notFound();
    }
  }
  const person = await loadPublicProfile(handle);
  const name = person?.name || getMemberName({ handle });
  return pageMetadata({
    title: name,
    description: person?.bio || `${name} on Cycle Found.`,
    path: `/u/${handle}`,
    image: person?.avatarUrl || null,
    imageAlt: name,
    type: "profile",
  });
}

async function currentHandleExists(handle: string) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !key) return true;
  const supabase = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data } = await supabase
    .from("profiles")
    .select("id")
    .ilike("handle", handle)
    .maybeSingle();
  return Boolean(data?.id);
}

export default async function ProfilePage({
  params,
}: {
  params: Promise<{ handle: string }>;
}) {
  const { handle: raw } = await params;
  const handle = String(raw || "").trim().toLowerCase();

  if (!isValidMemberHandle(handle)) notFound();

  try {
    const exists = await currentHandleExists(handle);
    if (!exists) {
      const redirect = await resolveHandleRedirect(handle);
      if (redirect?.currentHandle) {
        permanentRedirect(`/u/${redirect.currentHandle}`);
      }
    }
  } catch {
    /* client still resolves from directory / local store */
  }

  const [person, garage] = await Promise.all([
    loadPublicProfile(handle),
    loadPublicGarageForHandle(handle),
  ]);

  const fallback = person ? (
    <div className="mx-auto max-w-[1280px] px-8 py-16">
      <h1 className="section-title m-0 text-[clamp(32px,5vw,52px)]">{person.name}</h1>
      {person.loc ? <p className="mt-2 text-[15px] text-muted">{person.loc}</p> : null}
      {person.bio ? (
        <p className="mt-4 max-w-[640px] text-[17px] leading-[1.55] text-muted-2">
          {person.bio}
        </p>
      ) : null}
    </div>
  ) : (
    <div className="mx-auto max-w-[1280px] px-8 py-16 text-[15px] text-muted">
      Loading profile…
    </div>
  );

  return (
    <Suspense fallback={fallback}>
      <ProfilePageClient
        handle={handle}
        initialPerson={person}
        initialItems={garage?.items || []}
      />
    </Suspense>
  );
}
