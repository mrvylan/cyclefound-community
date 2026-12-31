-- profiles RLS is own-row, and anon has no SELECT on profiles.
-- Public Community policies cannot join profiles directly. Use a
-- security-definer helper that only returns whether a profile is hidden.

create or replace function public.is_hidden_community_profile(p_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = p_id
      and (
        coalesce(p.is_demo, false) = true
        or coalesce(p.is_bot, false) = true
        or coalesce(p.is_test_account, false) = true
      )
  );
$$;

comment on function public.is_hidden_community_profile(uuid) is
  'True when the profile is demo, bot, or test. Used by public RLS; does not expose profile rows.';

revoke all on function public.is_hidden_community_profile(uuid) from public;
grant execute on function public.is_hidden_community_profile(uuid) to anon, authenticated;

drop policy if exists "community_questions_select" on public.community_questions;
create policy "community_questions_select"
  on public.community_questions for select
  to anon, authenticated
  using (not public.is_hidden_community_profile(asker_id));

drop policy if exists "community_answers_select" on public.community_answers;
create policy "community_answers_select"
  on public.community_answers for select
  to anon, authenticated
  using (
    not public.is_hidden_community_profile(author_id)
    and exists (
      select 1
      from public.community_questions q
      where q.id = question_id
        and not public.is_hidden_community_profile(q.asker_id)
    )
  );

drop policy if exists "community_votes_select" on public.community_votes;
create policy "community_votes_select"
  on public.community_votes for select
  to anon, authenticated
  using (not public.is_hidden_community_profile(user_id));

drop policy if exists "garage_bikes_public_select" on public.garage_bikes;
create policy "garage_bikes_public_select"
  on public.garage_bikes
  for select
  to anon, authenticated
  using (
    is_public = true
    and archived = false
    and not public.is_hidden_community_profile(owner_id)
  );

drop policy if exists "garage_bike_photos_public_select" on public.garage_bike_photos;
create policy "garage_bike_photos_public_select"
  on public.garage_bike_photos
  for select
  to anon, authenticated
  using (
    exists (
      select 1
      from public.garage_bikes b
      where b.id = bike_id
        and b.is_public = true
        and b.archived = false
        and not public.is_hidden_community_profile(b.owner_id)
    )
  );

drop policy if exists "bike_listings_public_read_active" on public.bike_listings;
create policy "bike_listings_public_read_active"
  on public.bike_listings
  for select
  to anon, authenticated
  using (
    status = 'active'
    and not public.is_hidden_community_profile(seller_id)
  );

drop policy if exists "Public read published listings" on public.bike_listings;
create policy "Public read published listings"
  on public.bike_listings
  for select
  to anon, authenticated
  using (
    status = 'published'
    and not public.is_hidden_community_profile(seller_id)
  );

drop policy if exists "listing_photos_public_read_active" on public.listing_photos;
create policy "listing_photos_public_read_active"
  on public.listing_photos
  for select
  to anon, authenticated
  using (
    exists (
      select 1
      from public.bike_listings l
      where l.id = listing_id
        and l.status = 'active'
        and not public.is_hidden_community_profile(l.seller_id)
    )
  );

drop policy if exists "listing_photos_storage_select_active_public" on storage.objects;
create policy "listing_photos_storage_select_active_public"
  on storage.objects
  for select
  to anon, authenticated
  using (
    bucket_id = 'listing-photos'
    and exists (
      select 1
      from public.listing_photos ph
      join public.bike_listings l on l.id = ph.listing_id
      where ph.storage_path = name
        and l.status = 'active'
        and not public.is_hidden_community_profile(l.seller_id)
    )
  );

drop policy if exists "garage_photos_storage_select_public" on storage.objects;
create policy "garage_photos_storage_select_public"
  on storage.objects
  for select
  to anon, authenticated
  using (
    bucket_id = 'garage-photos'
    and exists (
      select 1
      from public.garage_bike_photos ph
      join public.garage_bikes b on b.id = ph.bike_id
      where ph.storage_path = name
        and b.is_public = true
        and b.archived = false
        and not public.is_hidden_community_profile(b.owner_id)
    )
  );

create or replace function public.is_discoverable_garage_part(p_bike_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.garage_bikes b
    where b.id = p_bike_id
      and b.item_kind = 'part'
      and b.open_to_offers = true
      and not public.is_hidden_community_profile(b.owner_id)
  );
$$;
