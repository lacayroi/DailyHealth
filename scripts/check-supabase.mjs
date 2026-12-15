import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import assert from 'node:assert/strict';
import { createClient } from '@supabase/supabase-js';

// Creates two synthetic accounts without sending email; deletes both in finally.
const ref = process.env.DAILYHEALTH_PROJECT_REF || 'elxxihainhbpamvieahc';
if (!/^[a-z]{20}$/.test(ref)) throw new Error('Invalid project reference');
const result = spawnSync('npm', ['exec','--yes','--package=supabase','--','supabase','projects','api-keys',`--remote=${ref}`,'--reveal','--output','json'], { encoding: 'utf8' });
if (result.status !== 0) throw new Error('Cannot read project credentials; CLI output suppressed');
const keys = JSON.parse(result.stdout), url = `https://${ref}.supabase.co`;
const anon = keys.find(k => k.type === 'publishable')?.api_key || keys.find(k => k.name === 'anon')?.api_key;
const service = keys.find(k => k.name === 'service_role')?.api_key;
assert.ok(anon && service, 'Required keys available');
const options = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(url, service, options), anonymous = createClient(url, anon, options);
const users = [];
try {
  const clients = [];
  for (let i = 0; i < 2; i++) {
    const email = `health-check-${randomBytes(10).toString('hex')}@example.invalid`, password = randomBytes(32).toString('base64url');
    const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
    assert.ok(created.data.user && !created.error, 'Synthetic account created');
    users.push(created.data.user.id);
    const client = createClient(url, anon, options);
    let signed;
    if (i === 0) {
      const generated = await admin.auth.admin.generateLink({ type: 'magiclink', email });
      const otp = generated.data.properties?.email_otp;
      assert.ok(otp && /^[0-9]{8}$/.test(otp), 'Eight-digit email OTP generated without sending email');
      signed = await client.auth.verifyOtp({ email, token: otp, type: 'email' });
    } else signed = await client.auth.signInWithPassword({ email, password });
    assert.ok(signed.data.session && !signed.error, 'Synthetic account authentication works');
    clients.push({ client, token: signed.data.session.access_token });
  }
  const [a,b] = clients;
  const state = { version: 1, test: 'temporary infrastructure permission check' };
  const saved = await a.client.rpc('save_health_record', { p_state: state, p_expected_revision: 0 });
  assert.equal(saved.error, null, 'Own snapshot can be saved'); assert.equal(saved.data, 1);
  const own = await a.client.from('health_records').select('user_id');
  assert.equal(own.data?.length, 1, 'Own snapshot can be read');
  const other = await b.client.from('health_records').select('user_id').eq('user_id', users[0]);
  assert.equal(other.error, null); assert.equal(other.data?.length, 0, 'Other account cannot read own snapshot');
  const overwrite = await b.client.from('health_records').update({ state }).eq('user_id', users[0]).select('user_id');
  assert.equal(overwrite.data?.length, 0, 'Other account cannot update snapshot');
  const denied = await anonymous.from('health_records').select('user_id');
  assert.ok(denied.error, 'Anonymous data access denied');
  const stale = await a.client.rpc('save_health_record', { p_state: state, p_expected_revision: 0 });
  assert.ok(stale.error?.message.includes('revision_conflict'), 'Stale overwrite rejected');
  const settings = await a.client.from('health_notification_settings').upsert({ user_id: users[0], enabled: true, consent_at: new Date().toISOString() });
  assert.equal(settings.error, null, 'Own notification settings saved');
  const isolated = await b.client.from('health_notification_settings').select('user_id');
  assert.equal(isolated.data?.length, 0, 'Notification consent isolated');
  const endpoint = 'https://fcm.googleapis.com/fcm/send/nonexistent-test-device';
  const invoke = (token, body, origin = 'https://lacayroi.github.io') => fetch(`${url}/functions/v1/push-test`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, apikey: anon, 'Content-Type': 'application/json', Origin: origin }, body: JSON.stringify(body) });
  assert.equal((await invoke('invalid', { endpoint })).status, 401, 'Push test rejects invalid JWT');
  assert.equal((await invoke(a.token, { endpoint })).status, 404, 'Push test refuses an unowned endpoint');
  assert.equal((await invoke(b.token, { endpoint })).status, 409, 'Push requires notification consent');
  assert.equal((await invoke(a.token, { endpoint: 'https://127.0.0.1/private' })).status, 400, 'Push rejects arbitrary destinations');
  assert.equal((await invoke(a.token, { endpoint }, 'https://other.invalid')).status, 403, 'Push checks browser origin');
  const secrets = Object.fromEntries(readFileSync(new URL('../.env.webpush.local', import.meta.url), 'utf8').split('\n').filter(s => /^[A-Z_]+=/.test(s)).map(s => [s.slice(0,s.indexOf('=')),s.slice(s.indexOf('=')+1)]));
  assert.equal((await fetch(`${url}/functions/v1/daily-digest`, { method:'POST', headers:{ Authorization:'Bearer invalid' } })).status, 401, 'Cron rejects invalid secret');
  const dispatch = await fetch(`${url}/functions/v1/daily-digest`, { method:'POST', headers:{ Authorization:`Bearer ${secrets.CRON_SECRET}` } });
  assert.equal(dispatch.status, 200, 'Authorized dispatch works');
  assert.equal((await dispatch.json()).failed, 0, 'Dispatch has no backend errors');
  assert.equal((await a.client.rpc('delete_my_health_data')).error, null, 'Account cloud data deletion works');
  console.log('Live checks passed: Auth, own-data access, cross-account isolation, anonymous denial, revisions, push authorization and Cron dispatch. No email or push was sent.');
} finally {
  let failed = false;
  for (const id of users) { const r = await admin.auth.admin.deleteUser(id); if (r.error) failed = true; }
  if (failed) throw new Error('Synthetic account cleanup requires attention');
  console.log('Temporary accounts removed.');
}
