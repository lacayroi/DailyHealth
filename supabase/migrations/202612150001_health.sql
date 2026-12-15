-- User-owned health snapshots. Never expose service-role credentials in the PWA.
create table public.health_records (
  user_id uuid primary key references auth.users(id) on delete cascade,
  state jsonb not null check (jsonb_typeof(state) = 'object' and state->>'version' = '1' and octet_length(state::text) <= 1048576),
  revision integer not null default 1 check (revision > 0),
  updated_at timestamptz not null default now()
);
create table public.health_push_subscriptions (
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null check (length(endpoint) < 4096 and endpoint like 'https://%'),
  p256dh text not null check (length(p256dh) between 20 and 256),
  auth text not null check (length(auth) between 10 and 256),
  created_at timestamptz not null default now(),
  primary key (user_id, endpoint)
);
create table public.health_notification_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  enabled boolean not null default false,
  medication_enabled boolean not null default false,
  daily_enabled boolean not null default false,
  environment_enabled boolean not null default false,
  weekly_enabled boolean not null default false,
  monthly_enabled boolean not null default false,
  yearly_enabled boolean not null default false,
  digest_time time not null default '07:00',
  consent_at timestamptz
);
create table public.health_notification_jobs (
  user_id uuid not null references auth.users(id) on delete cascade,
  job_key text not null check (length(job_key) <= 512),
  status text not null default 'processing' check (status in ('processing', 'accepted', 'failed')),
  attempts integer not null default 1,
  updated_at timestamptz not null default now(),
  primary key (user_id, job_key)
);
alter table public.health_records enable row level security;
alter table public.health_push_subscriptions enable row level security;
alter table public.health_notification_settings enable row level security;
alter table public.health_notification_jobs enable row level security;

create policy "Read own health record" on public.health_records for select to authenticated using ((select auth.uid()) = user_id);
create policy "Insert own health record" on public.health_records for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Update own health record" on public.health_records for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Delete own health record" on public.health_records for delete to authenticated using ((select auth.uid()) = user_id);
create policy "Manage own subscriptions" on public.health_push_subscriptions for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Manage own reminder settings" on public.health_notification_settings for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
-- No client policy for jobs. Only the server's service role may claim/update them.
revoke all on public.health_notification_jobs from anon, authenticated;
grant all on public.health_records, public.health_push_subscriptions, public.health_notification_settings, public.health_notification_jobs to service_role;
grant select, insert, update, delete on public.health_records, public.health_push_subscriptions, public.health_notification_settings to authenticated;
revoke all on public.health_records, public.health_push_subscriptions, public.health_notification_settings from anon;

-- Optimistic revision check prevents a stale device silently overwriting newer data.
create function public.save_health_record(p_state jsonb, p_expected_revision integer)
returns integer language plpgsql security invoker set search_path = '' as $$
declare next_revision integer;
begin
  if auth.uid() is null then raise exception 'authentication_required'; end if;
  if p_expected_revision = 0 then
    insert into public.health_records(user_id,state,revision) values(auth.uid(),p_state,1)
    on conflict (user_id) do nothing returning revision into next_revision;
  else
    update public.health_records set state = p_state, revision = revision + 1, updated_at = now()
    where user_id = auth.uid() and revision = p_expected_revision returning revision into next_revision;
  end if;
  if next_revision is null then raise exception 'revision_conflict'; end if;
  return next_revision;
end;
$$;
revoke all on function public.save_health_record(jsonb,integer) from public, anon;
grant execute on function public.save_health_record(jsonb,integer) to authenticated;

-- Atomic claim with a two-minute lease and at most three provider attempts.
create function public.claim_health_notification(p_user_id uuid,p_job_key text)
returns boolean language plpgsql security invoker set search_path = '' as $$
declare claimed text;
begin
  insert into public.health_notification_jobs as jobs(user_id,job_key) values(p_user_id,p_job_key)
  on conflict(user_id,job_key) do update set status='processing',attempts=jobs.attempts+1,updated_at=now()
  where jobs.status <> 'accepted' and jobs.attempts < 3
    and (jobs.status='failed' or jobs.updated_at < now()-interval '2 minutes')
  returning job_key into claimed;
  return claimed is not null;
end;
$$;
revoke all on function public.claim_health_notification(uuid,text) from public,anon,authenticated;
grant execute on function public.claim_health_notification(uuid,text) to service_role;

-- Explicit account-data removal also removes notification endpoints and queued jobs.
create function public.delete_my_health_data()
returns void language plpgsql security invoker set search_path = '' as $$
begin
  delete from public.health_push_subscriptions where user_id=auth.uid();
  delete from public.health_notification_settings where user_id=auth.uid();
  delete from public.health_records where user_id=auth.uid();
end;
$$;
revoke all on function public.delete_my_health_data() from public,anon;
grant execute on function public.delete_my_health_data() to authenticated;
