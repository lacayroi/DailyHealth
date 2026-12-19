import { PGlite } from '@electric-sql/pglite';
import { readFile } from 'node:fs/promises';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { mergeMovement, remoteMovement } from '../src/lib/movement';

const A = '00000000-0000-0000-0000-000000000001', B = '00000000-0000-0000-0000-000000000002';
let db: PGlite, token = '', today = '', yesterday = '';
async function as(role: string, uid = '') { await db.exec(`reset role; set role ${role};`); await db.query("select set_config('request.jwt.claim.sub',$1,false)", [uid]); }
const send = (dates: string, steps: string, kmDates = '', km = '', key = token, source = 'Garmin') =>
  db.query<{ r: { saved: number } }>('select public.receive_movement($1,$2,$3,$4,$5,$6) as r', [key, source, dates, steps, kmDates, km]);
const days = async () => (await db.query<{ day: string; steps: number; km: number }>('select day::text, steps::float, distance_km::float as km from public.health_movement_days order by day')).rows;
beforeAll(async () => {
  db = new PGlite();
  await db.exec(`create schema auth;
    create table auth.users(id uuid primary key);
    create role anon; create role authenticated; create role service_role bypassrls;
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    grant usage on schema auth,public to anon,authenticated,service_role;
    grant execute on function auth.uid() to anon,authenticated,service_role;
    insert into auth.users(id) values('${A}'),('${B}');`);
  for (const file of ['202612150001_health.sql', '202612190001_movement_sync.sql'])
    await db.exec(await readFile(new URL('../supabase/migrations/' + file, import.meta.url), 'utf8'));
  ({ today, yesterday } = (await db.query<{ today: string; yesterday: string }>('select current_date::text today, (current_date-1)::text yesterday')).rows[0]);
  await as('authenticated', A);
  token = (await db.query<{ t: string }>('select public.create_movement_link() t')).rows[0].t;
}, 30000);
afterAll(async () => { await db?.close(); });

describe('daily movement from the iPhone Shortcut', () => {
  it('accepts lists in either number locale and never lowers a day', async () => {
    await as('anon');
    expect((await send(`${yesterday}\n${today}`, '4.321\n1234,5', today, '1,234')).rows[0].r).toEqual({ saved: 3 });
    await send(`${yesterday}T00:00:00+07:00\n${today}`, '12 count\n2000');
    await as('authenticated', A);
    expect(await days()).toEqual([{ day: yesterday, steps: 4321, km: null }, { day: today, steps: 2000, km: 1.234 }]);
  });
  it('rejects bad tokens, mismatched lists, dates and numbers', async () => {
    await as('anon');
    await expect(send(today, '1', '', '', 'guess')).rejects.toThrow('invalid_token');
    await expect(send(`${today}\n${yesterday}`, '1')).rejects.toThrow('dates_and_values_differ');
    await expect(send('19/12/2026', '1')).rejects.toThrow('invalid_date');
    await expect(send('2001-01-01', '1')).rejects.toThrow('invalid_date');
    await expect(send(today, '-5')).rejects.toThrow('invalid_number');
    await expect(send(today, '1', '', '', token, 'Other')).rejects.toThrow('invalid_source');
  });
  it('keeps days and link secrets private', async () => {
    await as('anon');
    await expect(db.query('select * from public.health_movement_days')).rejects.toThrow(/permission denied/);
    await expect(db.query('select public.create_movement_link()')).rejects.toThrow(/permission denied/);
    await as('authenticated', B);
    expect(await days()).toEqual([]);
    await as('authenticated', A);
    await expect(db.query('select token_hash from public.health_movement_links')).rejects.toThrow(/permission denied/);
    await expect(db.query('update public.health_movement_days set steps=1')).rejects.toThrow(/permission denied/);
  });
  it('revokes the old token and removes everything with the account data', async () => {
    const old = token;
    token = (await db.query<{ t: string }>('select public.create_movement_link() t')).rows[0].t;
    await as('anon');
    await expect(send(today, '1', '', '', old)).rejects.toThrow('invalid_token');
    await as('authenticated', A);
    await db.query('select public.delete_my_health_data()');
    expect(await days()).toEqual([]);
    await as('anon');
    await expect(send(today, '1')).rejects.toThrow('invalid_token');
  });
});

describe('merging automatic movement', () => {
  it('prefers Garmin, keeps imported workouts and leaves unchanged history untouched', () => {
    const old = { '2026-12-18': { steps: { value: 900, source: 'Garmin' as const }, walkingMinutes: { value: 20, source: 'Garmin' as const } }, '2026-12-17': { steps: { value: 9000, source: 'iPhone' as const } } };
    const row = { day: '2026-12-18', source: 'Garmin' as const, steps: 1000, distance_km: null };
    const next = mergeMovement(old, remoteMovement([row, { ...row, source: 'iPhone', steps: 5000 }, { ...row, day: '2026-12-17', steps: 7000 }]));
    expect(next['2026-12-18']).toEqual({ steps: { value: 1000, source: 'Garmin' }, walkingMinutes: { value: 20, source: 'Garmin' } });
    expect(next['2026-12-17'].steps).toEqual({ value: 7000, source: 'Garmin' });
    expect(mergeMovement(next, remoteMovement([row]))).toBe(next);
    expect(mergeMovement(next, remoteMovement([{ ...row, source: 'iPhone', steps: 5000 }]))).toBe(next);
  });
});
