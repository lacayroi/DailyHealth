import { createClient } from 'npm:@supabase/supabase-js@2';
// @deno-types="npm:@types/web-push@3.6.4"
import webpush from 'npm:web-push@3.6.7';
import { isAppData } from '../../../src/lib/model.ts';
import { allowedPushEndpoint, scheduledCandidates, zonedParts } from '../_shared/schedule.ts';

// Cron only. The browser never calls this endpoint or receives these secrets.
Deno.serve(async request => {
  if (request.method !== 'POST') return new Response('Method not allowed', { status: 405 });
  const expected = Deno.env.get('CRON_SECRET');
  const presented = request.headers.get('Authorization')?.replace(/^Bearer /, '') || '';
  if (!expected || presented.length !== expected.length) return new Response('Unauthorized', { status: 401 });
  let different = 0; for (let i = 0; i < expected.length; i++) different |= expected.charCodeAt(i) ^ presented.charCodeAt(i);
  if (different) return new Response('Unauthorized', { status: 401 });
  const required = ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY', 'VAPID_SUBJECT'];
  if (required.some(key => !Deno.env.get(key))) return new Response('Service not configured', { status: 503 });
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  webpush.setVapidDetails(Deno.env.get('VAPID_SUBJECT')!, Deno.env.get('VAPID_PUBLIC_KEY')!, Deno.env.get('VAPID_PRIVATE_KEY')!);
  const now = new Date();
  let accepted = 0, failed = 0, processed = 0, offset = 0;
  // No health details, endpoint URLs, names or tokens are written to logs/responses.
  try {
    while (true) {
      const { data: settings, error } = await db.from('health_notification_settings').select('*').eq('enabled', true).not('consent_at', 'is', null).range(offset, offset + 99).order('user_id');
      if (error) throw error;
      if (!settings?.length) break;
      for (const setting of settings) {
        const uid = setting.user_id;
        const [{ data: record, error: recordError }, { data: subscriptions, error: subError }] = await Promise.all([
          db.from('health_records').select('state').eq('user_id', uid).maybeSingle(),
          db.from('health_push_subscriptions').select('*').eq('user_id', uid),
        ]);
        if (recordError || subError) { failed++; continue; }
        if (!record || !isAppData(record.state) || !subscriptions?.length) continue;
        const state = record.state;
        let jobs;
        try { jobs = scheduledCandidates(state, setting, now); } catch { failed++; continue; }
        // Environment checks are opt-in, at most one notice/day, with a recent saved location.
        if (setting.environment_enabled && now.getUTCMinutes() % 30 === 0 && state.location && now.getTime() - Date.parse(state.location.updatedAt) <= 48 * 3600000) {
          try {
            const { latitude, longitude } = state.location;
            const [weather, air] = await Promise.all([
              fetch(`https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&current=apparent_temperature`, { signal: AbortSignal.timeout(7000) }).then(r => r.ok ? r.json() : null),
              fetch(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${latitude}&longitude=${longitude}&current=us_aqi`, { signal: AbortSignal.timeout(7000) }).then(r => r.ok ? r.json() : null),
            ]);
            if ((Number.isFinite(weather?.current?.apparent_temperature) && weather.current.apparent_temperature >= 35) || (Number.isFinite(air?.current?.us_aqi) && air.current.us_aqi > 100))
              jobs.push({ key: `environment|${zonedParts(now, state.profile.timezone).date}`, kind: 'environment' });
          } catch { /* Unknown weather does not become a health alert. */ }
        }
        for (const job of jobs) {
          const claim = await db.rpc('claim_health_notification', { p_user_id: uid, p_job_key: job.key });
          if (claim.error) { failed++; continue; }
          if (!claim.data) continue;
          let success = false;
          for (const sub of subscriptions) {
            if (!allowedPushEndpoint(sub.endpoint)) continue;
            try {
              // The service worker deliberately displays a generic, private notification.
              await webpush.sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, JSON.stringify({ kind: job.kind }), { TTL: 300, urgency: 'normal', timeout: 8000 });
              success = true;
            } catch (error) {
              const status = (error as { statusCode?: number }).statusCode;
              if (status === 404 || status === 410) await db.from('health_push_subscriptions').delete().eq('user_id', uid).eq('endpoint', sub.endpoint);
            }
          }
          const result = await db.from('health_notification_jobs').update({ status: success ? 'accepted' : 'failed', updated_at: new Date().toISOString() }).eq('user_id', uid).eq('job_key', job.key);
          if (result.error) failed++;
          if (success) accepted++; else failed++;
        }
        processed++;
      }
      if (settings.length < 100) break;
      offset += 100;
      // MVP workload bound; shard this worker before exceeding 1,000 opted-in users.
      if (offset >= 1000) break;
    }
    await db.from('health_notification_jobs').delete().lt('updated_at', new Date(now.getTime() - 35 * 86400000).toISOString());
    return Response.json({ processed, accepted, failed });
  } catch { return Response.json({ error: 'dispatch_failed' }, { status: 500 }); }
});
