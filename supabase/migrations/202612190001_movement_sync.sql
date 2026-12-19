-- Daily movement sent by a personal iPhone Shortcut. Only a hash of its token is stored.
create table public.health_movement_links (
  user_id uuid primary key references auth.users(id) on delete cascade,
  token_hash text not null unique,
  created_at timestamptz not null default now(),
  last_received_at timestamptz
);
create table public.health_movement_days (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  source text not null check (source in ('Garmin', 'iPhone')),
  steps numeric check (steps between 0 and 200000),
  distance_km numeric check (distance_km between 0 and 500),
  updated_at timestamptz not null default now(),
  primary key (user_id, day, source)
);
alter table public.health_movement_links enable row level security;
alter table public.health_movement_days enable row level security;
create policy "Read own movement link" on public.health_movement_links for select to authenticated using ((select auth.uid()) = user_id);
create policy "Read own movement days" on public.health_movement_days for select to authenticated using ((select auth.uid()) = user_id);
revoke all on public.health_movement_links, public.health_movement_days from public, anon, authenticated;
grant select (user_id, created_at, last_received_at) on public.health_movement_links to authenticated;
grant select on public.health_movement_days to authenticated;
grant all on public.health_movement_links, public.health_movement_days to service_role;

-- Returns the token once. Calling it again replaces (revokes) the previous token.
create function public.create_movement_link()
returns text language plpgsql security definer set search_path = '' as $$
declare token text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  if auth.uid() is null then raise exception 'authentication_required'; end if;
  insert into public.health_movement_links(user_id, token_hash)
  values (auth.uid(), encode(sha256(convert_to(token, 'UTF8')), 'hex'))
  on conflict (user_id) do update set token_hash = excluded.token_hash, created_at = now(), last_received_at = null;
  return token;
end;
$$;
create function public.remove_movement_link()
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'authentication_required'; end if;
  delete from public.health_movement_days where user_id = auth.uid();
  delete from public.health_movement_links where user_id = auth.uid();
end;
$$;

-- Shortcuts writes numbers in the phone's locale: 5.4, 5,4, 1.234 or "1234 count".
create function public.movement_number(p_text text)
returns numeric language plpgsql immutable set search_path = '' as $$
declare s text := regexp_replace(p_text, '[^0-9.,-]', '', 'g');
begin
  if s ~ '^[1-9][0-9]{0,2}([.,][0-9]{3})+$' and p_text !~* 'km' then s := regexp_replace(s, '[.,]', '', 'g');
  elsif s ~ '[.,].*[.,]' then s := regexp_replace(regexp_replace(s, '[.,](?=.*[.,])', '', 'g'), ',', '.');
  else s := replace(s, ',', '.'); end if;
  if s !~ '^[0-9]+(\.[0-9]+)?$' then raise exception 'invalid_number'; end if;
  return s::numeric;
end;
$$;

-- Newline-separated lists are what Shortcuts produces when a list is put in a text field.
create function public.receive_movement(
  p_token text, p_source text, p_step_dates text, p_steps text,
  p_distance_dates text default '', p_distances text default ''
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  owner_id uuid;
  dates text[]; amounts text[];
  metric text; d date; n numeric; saved integer := 0;
begin
  select user_id into owner_id from public.health_movement_links
  where token_hash = encode(sha256(convert_to(coalesce(p_token, ''), 'UTF8')), 'hex');
  if owner_id is null then raise exception 'invalid_token'; end if;
  if p_source is null or p_source not in ('Garmin', 'iPhone') then raise exception 'invalid_source'; end if;
  if length(concat(p_step_dates, p_steps, p_distance_dates, p_distances)) > 20000 then raise exception 'too_much_data'; end if;
  foreach metric in array array['steps', 'distance'] loop
    dates := array(select trim(x) from regexp_split_to_table(case metric when 'steps' then p_step_dates else p_distance_dates end, E'[\r\n]+') with ordinality t(x, i) where trim(x) <> '' order by i);
    amounts := array(select trim(x) from regexp_split_to_table(case metric when 'steps' then p_steps else p_distances end, E'[\r\n]+') with ordinality t(x, i) where trim(x) <> '' order by i);
    if cardinality(dates) <> cardinality(amounts) then raise exception 'dates_and_values_differ'; end if;
    if cardinality(dates) > 62 then raise exception 'too_much_data'; end if;
    for i in 1..cardinality(dates) loop
      if dates[i] !~ '^\d{4}-\d{2}-\d{2}' then raise exception 'invalid_date'; end if;
      d := left(dates[i], 10)::date;
      if d < current_date - 400 or d > current_date + 1 then raise exception 'invalid_date'; end if;
      -- "km" tells the parser that 1.234 is a decimal, never 1234.
      n := public.movement_number(amounts[i] || case metric when 'distance' then ' km' else '' end);
      -- A rolling window can cut its oldest day short: never lower a day's total.
      insert into public.health_movement_days as m(user_id, day, source, steps, distance_km)
      values (owner_id, d, p_source, case metric when 'steps' then n end, case metric when 'distance' then n end)
      on conflict (user_id, day, source) do update set
        steps = greatest(m.steps, excluded.steps), distance_km = greatest(m.distance_km, excluded.distance_km), updated_at = now();
      saved := saved + 1;
    end loop;
  end loop;
  if saved > 0 then update public.health_movement_links set last_received_at = now() where user_id = owner_id; end if;
  return jsonb_build_object('saved', saved);
end;
$$;

create or replace function public.delete_my_health_data()
returns void language plpgsql security invoker set search_path = '' as $$
begin
  perform public.remove_movement_link();
  delete from public.health_push_subscriptions where user_id=auth.uid();
  delete from public.health_notification_settings where user_id=auth.uid();
  delete from public.health_records where user_id=auth.uid();
end;
$$;

revoke all on function public.create_movement_link(), public.remove_movement_link(), public.movement_number(text),
  public.receive_movement(text, text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.create_movement_link(), public.remove_movement_link() to authenticated;
-- The Shortcut has no login session; the 244-bit token is its credential.
grant execute on function public.receive_movement(text, text, text, text, text, text) to anon;
