import { createClient } from 'npm:@supabase/supabase-js@2';
// @deno-types="npm:@types/web-push@3.6.4"
import webpush from 'npm:web-push@3.6.7';
import { handlePushTest } from '../_shared/push-test.ts';

// JWT verification happens through Auth.getUser below, including asymmetric JWTs.
Deno.serve(async request => {
  const origins = (Deno.env.get('APP_ORIGINS') || 'https://lacayroi.github.io').split(',').map(s => s.trim());
  const origin = request.headers.get('Origin');
  if (origin && !origins.includes(origin)) return Response.json({ error: 'origin_not_allowed' }, { status: 403 });
  try {
    const required = ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY', 'VAPID_SUBJECT'];
    if (required.some(key => !Deno.env.get(key))) throw new Error('missing_configuration');
    const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
    webpush.setVapidDetails(Deno.env.get('VAPID_SUBJECT')!, Deno.env.get('VAPID_PUBLIC_KEY')!, Deno.env.get('VAPID_PRIVATE_KEY')!);
    return await handlePushTest(request, {
      origins,
      authenticate: async token => { const { data, error } = await db.auth.getUser(token); return error ? null : data.user?.id || null; },
      enabled: async userId => { const { data, error } = await db.from('health_notification_settings').select('enabled').eq('user_id', userId).maybeSingle(); if (error) throw error; return data?.enabled === true; },
      loadSubscription: async (userId, endpoint) => { const { data, error } = await db.from('health_push_subscriptions').select('endpoint,p256dh,auth').eq('user_id', userId).eq('endpoint', endpoint).maybeSingle(); if (error) throw error; return data; },
      claim: async (userId, key) => { const { data, error } = await db.rpc('claim_health_notification', { p_user_id: userId, p_job_key: key }); if (error) throw error; return data === true; },
      send: async subscription => { await webpush.sendNotification({ endpoint: subscription.endpoint, keys: { p256dh: subscription.p256dh, auth: subscription.auth } }, JSON.stringify({ kind: 'test' }), { TTL: 60, urgency: 'normal', timeout: 8000 }); },
      mark: async (userId, key, status) => { const { error } = await db.from('health_notification_jobs').update({ status, updated_at: new Date().toISOString() }).eq('user_id', userId).eq('job_key', key); if (error) throw error; },
      remove: async (userId, endpoint) => { const { error } = await db.from('health_push_subscriptions').delete().eq('user_id', userId).eq('endpoint', endpoint); if (error) throw error; },
    });
  } catch {
    return Response.json({ error: 'service_unavailable' }, { status: 503, headers: origin ? { 'Access-Control-Allow-Origin': origin, 'Vary': 'Origin' } : {} });
  }
});
