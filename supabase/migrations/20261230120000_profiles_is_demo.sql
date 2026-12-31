-- Demo / persona visibility. Public Community reads hide is_demo profiles
-- and every question, answer, vote, garage item, and listing they own.
-- Admins view demo rows through service-role APIs in labeled demo mode.

alter table public.profiles
  add column if not exists is_demo boolean not null default false;

comment on column public.profiles.is_demo is
  'Demo or persona accounts. Hidden from public Community surfaces. Service-role only.';

insert into public.community_settings (key, value_int)
values ('founding_spots_min_real_members', 30)
on conflict (key) do nothing;

comment on table public.community_settings is
  'App config integers (founding_member_cap, founding_spots_min_real_members). Not user-writable.';

-- Keep is_demo client-immutable, same as is_bot / is_test_account.
create or replace function public.profiles_assign_member_number()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  next_num integer;
  cap integer;
  jwt_role text;
begin
  jwt_role := coalesce(
    nullif(current_setting('request.jwt.claim.role', true), ''),
    nullif(auth.jwt() ->> 'role', '')
  );

  if tg_op = 'UPDATE' and coalesce(jwt_role, '') is distinct from 'service_role' then
    new.is_test_account := old.is_test_account;
    new.is_bot := old.is_bot;
    new.is_demo := old.is_demo;
    if not (
      new.handle is not null
      and old.handle is null
      and old.member_number is null
      and coalesce(new.is_test_account, false) = false
      and coalesce(new.is_bot, false) = false
      and coalesce(new.is_demo, false) = false
    ) then
      new.member_number := old.member_number;
      new.is_founding_member := old.is_founding_member;
    end if;
  end if;

  -- Skip new founding assignment for demo/test/bot rows.
  -- Keep an already-assigned member_number until an approved merge/removal.
  if coalesce(new.is_test_account, false)
     or coalesce(new.is_bot, false)
     or coalesce(new.is_demo, false) then
    if new.member_number is null then
      new.is_founding_member := false;
    end if;
    return new;
  end if;

  if new.handle is not null
     and btrim(new.handle) <> ''
     and new.member_number is null
     and (
       tg_op = 'INSERT'
       or old.handle is null
       or btrim(coalesce(old.handle, '')) = ''
     )
  then
    perform pg_advisory_xact_lock(872014001);

    select coalesce(value_int, 50) into cap
    from public.community_settings
    where key = 'founding_member_cap';
    cap := coalesce(cap, 50);

    select coalesce(max(member_number), 0) + 1 into next_num
    from public.profiles
    where coalesce(is_test_account, false) = false
      and coalesce(is_bot, false) = false
      and coalesce(is_demo, false) = false
      and member_number is not null;

    new.member_number := next_num;
    new.is_founding_member := next_num <= cap;
  end if;

  return new;
end;
$$;

drop trigger if exists profiles_assign_member_number on public.profiles;
create trigger profiles_assign_member_number
  before insert or update of handle, is_test_account, is_bot, is_demo, member_number, is_founding_member
  on public.profiles
  for each row
  execute function public.profiles_assign_member_number();

-- Existing bots and test accounts are demo. Confirmed test handle @dylan.
-- Disable the trigger so a re-run can still set is_demo.
alter table public.profiles disable trigger profiles_assign_member_number;
update public.profiles
set is_demo = true
where coalesce(is_bot, false) = true
   or coalesce(is_test_account, false) = true
   or lower(handle) in ('priya', 'wrench', 'dylan');
alter table public.profiles enable trigger profiles_assign_member_number;

-- Public Q&A: hide threads and answers owned by demo profiles.
drop policy if exists "community_questions_select" on public.community_questions;
create policy "community_questions_select"
  on public.community_questions for select
  to anon, authenticated
  using (
    exists (
      select 1
      from public.profiles p
      where p.id = asker_id
        and coalesce(p.is_demo, false) = false
        and coalesce(p.is_bot, false) = false
        and coalesce(p.is_test_account, false) = false
    )
  );

drop policy if exists "community_answers_select" on public.community_answers;
create policy "community_answers_select"
  on public.community_answers for select
  to anon, authenticated
  using (
    exists (
      select 1
      from public.profiles author
      where author.id = author_id
        and coalesce(author.is_demo, false) = false
        and coalesce(author.is_bot, false) = false
        and coalesce(author.is_test_account, false) = false
    )
    and exists (
      select 1
      from public.community_questions q
      join public.profiles asker on asker.id = q.asker_id
      where q.id = question_id
        and coalesce(asker.is_demo, false) = false
        and coalesce(asker.is_bot, false) = false
        and coalesce(asker.is_test_account, false) = false
    )
  );

drop policy if exists "community_votes_select" on public.community_votes;
create policy "community_votes_select"
  on public.community_votes for select
  to anon, authenticated
  using (
    exists (
      select 1
      from public.profiles p
      where p.id = user_id
        and coalesce(p.is_demo, false) = false
        and coalesce(p.is_bot, false) = false
        and coalesce(p.is_test_account, false) = false
    )
  );

-- Public garage rows stay hidden when the owner is demo.
drop policy if exists "garage_bikes_public_select" on public.garage_bikes;
create policy "garage_bikes_public_select"
  on public.garage_bikes
  for select
  to anon, authenticated
  using (
    is_public = true
    and archived = false
    and exists (
      select 1
      from public.profiles p
      where p.id = owner_id
        and coalesce(p.is_demo, false) = false
        and coalesce(p.is_bot, false) = false
        and coalesce(p.is_test_account, false) = false
    )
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
      join public.profiles p on p.id = b.owner_id
      where b.id = bike_id
        and b.is_public = true
        and b.archived = false
        and coalesce(p.is_demo, false) = false
        and coalesce(p.is_bot, false) = false
        and coalesce(p.is_test_account, false) = false
    )
  );

-- Public marketplace listings stay hidden when the seller is demo.
drop policy if exists "bike_listings_public_read_active" on public.bike_listings;
create policy "bike_listings_public_read_active"
  on public.bike_listings
  for select
  to anon, authenticated
  using (
    status = 'active'
    and exists (
      select 1
      from public.profiles p
      where p.id = seller_id
        and coalesce(p.is_demo, false) = false
        and coalesce(p.is_bot, false) = false
        and coalesce(p.is_test_account, false) = false
    )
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
      join public.profiles p on p.id = l.seller_id
      where l.id = listing_id
        and l.status = 'active'
        and coalesce(p.is_demo, false) = false
        and coalesce(p.is_bot, false) = false
        and coalesce(p.is_test_account, false) = false
    )
  );

drop policy if exists "Public read published listings" on public.bike_listings;
create policy "Public read published listings"
  on public.bike_listings
  for select
  to anon, authenticated
  using (
    status = 'published'
    and exists (
      select 1
      from public.profiles p
      where p.id = seller_id
        and coalesce(p.is_demo, false) = false
        and coalesce(p.is_bot, false) = false
        and coalesce(p.is_test_account, false) = false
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
      join public.profiles p on p.id = l.seller_id
      where ph.storage_path = name
        and l.status = 'active'
        and coalesce(p.is_demo, false) = false
        and coalesce(p.is_bot, false) = false
        and coalesce(p.is_test_account, false) = false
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
      join public.profiles p on p.id = b.owner_id
      where ph.storage_path = name
        and b.is_public = true
        and b.archived = false
        and coalesce(p.is_demo, false) = false
        and coalesce(p.is_bot, false) = false
        and coalesce(p.is_test_account, false) = false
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
    join public.profiles p on p.id = b.owner_id
    where b.id = p_bike_id
      and b.item_kind = 'part'
      and b.open_to_offers = true
      and coalesce(p.is_demo, false) = false
      and coalesce(p.is_bot, false) = false
      and coalesce(p.is_test_account, false) = false
  );
$$;

drop function if exists public.search_community_profiles(text, int);

create or replace function public.search_community_profiles(
  query text,
  result_limit int default 20
)
returns table (
  id uuid,
  handle text,
  display_name text,
  city text,
  state text,
  avatar_url text,
  rank real
)
language sql
stable
security definer
set search_path = public
as $$
  with q as (
    select nullif(btrim(query), '') as raw,
           least(greatest(coalesce(result_limit, 20), 1), 50) as lim
  ),
  tsq as (
    select
      case
        when q.raw is null then null
        else websearch_to_tsquery('english', q.raw)
      end as tsq,
      q.lim
    from q
  )
  select
    p.id,
    p.handle,
    nullif(btrim(p.display_name), '') as display_name,
    p.city,
    p.state,
    p.avatar_url,
    ts_rank(
      to_tsvector(
        'english',
        coalesce(p.handle, '') || ' ' ||
        coalesce(p.display_name, '') || ' ' ||
        coalesce(p.city, '') || ' ' ||
        coalesce(p.state, '')
      ),
      tsq.tsq
    ) as rank
  from public.profiles p
  cross join tsq
  where tsq.tsq is not null
    and p.handle is not null
    and coalesce(p.is_test_account, false) = false
    and coalesce(p.is_bot, false) = false
    and coalesce(p.is_demo, false) = false
    and to_tsvector(
      'english',
      coalesce(p.handle, '') || ' ' ||
      coalesce(p.display_name, '') || ' ' ||
      coalesce(p.city, '') || ' ' ||
      coalesce(p.state, '')
    ) @@ tsq.tsq
  order by rank desc, p.handle asc
  limit (select lim from tsq);
$$;

revoke all on function public.search_community_profiles(text, int) from public;
grant execute on function public.search_community_profiles(text, int) to authenticated;
grant execute on function public.search_community_profiles(text, int) to anon;
