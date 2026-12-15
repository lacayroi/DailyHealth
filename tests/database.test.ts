import { PGlite } from '@electric-sql/pglite';
import { readFile } from 'node:fs/promises';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { emptyData } from '../src/lib/model';

const A = '00000000-0000-0000-0000-000000000001', B = '00000000-0000-0000-0000-000000000002';
let db: PGlite;
async function asUser(uid: string) { await db.exec('reset role; set role authenticated;'); await db.query("select set_config('request.jwt.claim.sub',$1,false)", [uid]); }
beforeAll(async () => {
  db = new PGlite();
  await db.exec(`create schema auth;
    create table auth.users(id uuid primary key);
    create role anon; create role authenticated; create role service_role bypassrls;
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    grant usage on schema auth,public to anon,authenticated,service_role;
    grant execute on function auth.uid() to anon,authenticated,service_role;
    insert into auth.users(id) values('${A}'),('${B}');`);
  await db.exec(await readFile(new URL('../supabase/migrations/202612150001_health.sql', import.meta.url), 'utf8'));
}, 30000);
afterAll(async () => { await db?.close(); });

describe('PostgreSQL health data permissions and revisions', () => {
  it('saves own snapshot and rejects stale revisions', async () => {
    await asUser(A);
    const state = JSON.stringify(emptyData());
    const first = await db.query<{ revision: number }>('select public.save_health_record($1::jsonb,0) as revision', [state]);
    expect(first.rows[0].revision).toBe(1);
    const second = await db.query<{ revision: number }>('select public.save_health_record($1::jsonb,1) as revision', [state]);
    expect(second.rows[0].revision).toBe(2);
    await expect(db.query('select public.save_health_record($1::jsonb,1)', [state])).rejects.toThrow('revision_conflict');
  });
  it('prevents a second user from reading, inserting or changing another user records', async () => {
    await asUser(B);
    expect((await db.query('select * from public.health_records')).rows).toHaveLength(0);
    expect((await db.query('update public.health_records set revision=99 returning *')).rows).toHaveLength(0);
    await expect(db.query('insert into public.health_records(user_id,state) values($1,$2::jsonb)', [A, JSON.stringify(emptyData())])).rejects.toThrow(/row-level security/);
    await db.query('select public.save_health_record($1::jsonb,0)', [JSON.stringify(emptyData())]);
    const rows = (await db.query<{ user_id: string }>('select user_id from public.health_records')).rows;
    expect(rows).toEqual([{ user_id: B }]);
  });
  it('isolates push endpoints and reminder consent across accounts', async () => {
    await asUser(A);
    await db.query('insert into public.health_push_subscriptions(user_id,endpoint,p256dh,auth) values($1,$2,$3,$4)', [A, 'https://fcm.googleapis.com/example', 'a'.repeat(30), 'b'.repeat(20)]);
    await db.query('insert into public.health_notification_settings(user_id,enabled,consent_at) values($1,true,now())', [A]);
    await asUser(B);
    expect((await db.query('select * from public.health_push_subscriptions')).rows).toHaveLength(0);
    expect((await db.query('select * from public.health_notification_settings')).rows).toHaveLength(0);
    expect((await db.query('update public.health_notification_settings set enabled=false returning *')).rows).toHaveLength(0);
  });
  it('rejects anonymous health access and client-side notification claims', async () => {
    await asUser(A);
    await expect(db.query('select public.claim_health_notification($1,$2)', [A, 'test'])).rejects.toThrow(/permission denied/);
    await expect(db.query('select * from public.health_notification_jobs')).rejects.toThrow(/permission denied/);
    await db.exec('reset role; set role anon;');
    await expect(db.query('select * from public.health_records')).rejects.toThrow(/permission denied/);
  });
  it('claims jobs once, retries failed jobs and never retries accepted ones', async () => {
    await db.exec('reset role; set role service_role;');
    const claim = () => db.query<{ claimed: boolean }>('select public.claim_health_notification($1,$2) as claimed', [A, 'daily|2026-12-15']);
    expect((await claim()).rows[0].claimed).toBe(true);
    expect((await claim()).rows[0].claimed).toBe(false);
    await db.query("update public.health_notification_jobs set status='failed' where user_id=$1", [A]);
    expect((await claim()).rows[0].claimed).toBe(true);
    await db.query("update public.health_notification_jobs set status='accepted' where user_id=$1", [A]);
    expect((await claim()).rows[0].claimed).toBe(false);
  });
  it('removes own cloud data without deleting another account records', async () => {
    await asUser(A); await db.query('select public.delete_my_health_data()');
    expect((await db.query('select * from public.health_records')).rows).toHaveLength(0);
    expect((await db.query('select * from public.health_push_subscriptions')).rows).toHaveLength(0);
    expect((await db.query('select * from public.health_notification_settings')).rows).toHaveLength(0);
    await asUser(B); expect((await db.query('select * from public.health_records')).rows).toHaveLength(1);
  });
});
