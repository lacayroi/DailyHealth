import { allowedPushEndpoint } from './schedule.ts';

export interface TestSubscription { endpoint: string; p256dh: string; auth: string; }
export interface PushTestServices {
  origins: string[];
  authenticate: (token: string) => Promise<string | null>;
  loadSubscription: (userId: string, endpoint: string) => Promise<TestSubscription | null>;
  enabled: (userId: string) => Promise<boolean>;
  claim: (userId: string, key: string) => Promise<boolean>;
  send: (subscription: TestSubscription) => Promise<void>;
  mark: (userId: string, key: string, status: 'accepted' | 'failed') => Promise<void>;
  remove: (userId: string, endpoint: string) => Promise<void>;
  now?: () => Date;
}

export async function handlePushTest(request: Request, services: PushTestServices): Promise<Response> {
  const origin = request.headers.get('Origin');
  const headers: Record<string, string> = {
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Vary': 'Origin',
  };
  if (origin && !services.origins.includes(origin)) return Response.json({ error: 'origin_not_allowed' }, { status: 403 });
  if (origin) headers['Access-Control-Allow-Origin'] = origin;
  const reply = (body: object, status = 200) => Response.json(body, { status, headers });
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  if (request.method !== 'POST') return reply({ error: 'method_not_allowed' }, 405);
  const token = request.headers.get('Authorization')?.match(/^Bearer (.+)$/i)?.[1];
  if (!token) return reply({ error: 'authentication_required' }, 401);
  try {
    const userId = await services.authenticate(token);
    if (!userId) return reply({ error: 'authentication_required' }, 401);
    if (Number(request.headers.get('Content-Length') || 0) > 5000) return reply({ error: 'invalid_request' }, 400);
    const body = await request.json().catch(() => null);
    if (typeof body?.endpoint !== 'string' || body.endpoint.length > 4096 || !allowedPushEndpoint(body.endpoint)) return reply({ error: 'invalid_endpoint' }, 400);
    if (!await services.enabled(userId)) return reply({ error: 'notifications_disabled' }, 409);
    const subscription = await services.loadSubscription(userId, body.endpoint);
    if (!subscription) return reply({ error: 'subscription_not_found' }, 404);
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(subscription.endpoint));
    const device = Array.from(new Uint8Array(digest).slice(0, 8), b => b.toString(16).padStart(2, '0')).join('');
    const key = `test|${(services.now?.() || new Date()).toISOString().slice(0, 16)}|${device}`;
    if (!await services.claim(userId, key)) return reply({ error: 'test_rate_limit' }, 429);
    try {
      await services.send(subscription);
      await services.mark(userId, key, 'accepted');
      return reply({ accepted: true });
    } catch (error) {
      const expired = [404, 410].includes((error as { statusCode?: number }).statusCode || 0);
      if (expired) await services.remove(userId, subscription.endpoint);
      await services.mark(userId, key, 'failed');
      return reply({ error: expired ? 'subscription_expired' : 'provider_unavailable' }, 502);
    }
  } catch { return reply({ error: 'service_unavailable' }, 503); }
}
