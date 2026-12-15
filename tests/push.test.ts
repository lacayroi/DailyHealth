import { describe, expect, it, vi } from 'vitest';
import { handlePushTest, type PushTestServices } from '../supabase/functions/_shared/push-test';
import { loginErrorMessage, pushKeyMatches } from '../src/lib/push';

const endpoint = 'https://fcm.googleapis.com/fcm/send/test-device';
function fixture(overrides: Partial<PushTestServices> = {}) {
  return { origins: ['https://lacayroi.github.io'], authenticate: vi.fn(async () => 'owner'),
    enabled: vi.fn(async () => true), loadSubscription: vi.fn(async () => ({ endpoint, p256dh: 'key', auth: 'auth' })),
    claim: vi.fn(async () => true), send: vi.fn(async () => {}), mark: vi.fn(async () => {}), remove: vi.fn(async () => {}),
    now: () => new Date('2026-12-15T09:00:00Z'), ...overrides } satisfies PushTestServices;
}
function request(body: unknown = { endpoint }, headers: Record<string, string> = {}) {
  return new Request('https://example.test/push-test', { method: 'POST', headers: { Origin: 'https://lacayroi.github.io', Authorization: 'Bearer user-jwt', 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) });
}
describe('authenticated device push test', () => {
  it('rejects untrusted origins and invalid authentication before reading subscriptions', async () => {
    const s = fixture({ authenticate: vi.fn(async () => null) });
    expect((await handlePushTest(request({}, { Origin: 'https://other.test' }), s)).status).toBe(403);
    expect(s.authenticate).not.toHaveBeenCalled();
    expect((await handlePushTest(request(), s)).status).toBe(401);
    expect(s.loadSubscription).not.toHaveBeenCalled(); expect(s.send).not.toHaveBeenCalled();
  });
  it('rejects arbitrary destinations, disabled reminders and endpoints outside own account', async () => {
    const s = fixture();
    expect((await handlePushTest(request({ endpoint: 'https://127.0.0.1/private' }), s)).status).toBe(400);
    expect(s.send).not.toHaveBeenCalled();
    const off = fixture({ enabled: vi.fn(async () => false) });
    expect((await handlePushTest(request(), off)).status).toBe(409); expect(off.loadSubscription).not.toHaveBeenCalled();
    const missing = fixture({ loadSubscription: vi.fn(async () => null) });
    expect((await handlePushTest(request(), missing)).status).toBe(404);
    expect(missing.loadSubscription).toHaveBeenCalledWith('owner', endpoint); expect(missing.send).not.toHaveBeenCalled();
  });
  it('uses a per-device minute claim, sends once and marks provider acceptance', async () => {
    const s = fixture();
    const result = await handlePushTest(request(), s);
    expect(result.status).toBe(200); expect(await result.json()).toEqual({ accepted: true });
    expect(s.send).toHaveBeenCalledTimes(1);
    expect(s.claim).toHaveBeenCalledWith('owner', expect.stringMatching(/^test\|2026-12-15T09:00\|[a-f0-9]{16}$/));
    expect(s.mark).toHaveBeenCalledWith('owner', expect.any(String), 'accepted');
    const limited = fixture({ claim: vi.fn(async () => false) });
    expect((await handlePushTest(request(), limited)).status).toBe(429); expect(limited.send).not.toHaveBeenCalled();
  });
  it('removes only the expired device and retains retryable provider failures', async () => {
    const expired = fixture({ send: vi.fn(async () => { throw { statusCode: 410 }; }) });
    const result = await handlePushTest(request(), expired);
    expect(result.status).toBe(502); expect(await result.json()).toEqual({ error: 'subscription_expired' });
    expect(expired.remove).toHaveBeenCalledWith('owner', endpoint);
    expect(expired.mark).toHaveBeenCalledWith('owner', expect.any(String), 'failed');
    const temporary = fixture({ send: vi.fn(async () => { throw { statusCode: 503 }; }) });
    await handlePushTest(request(), temporary); expect(temporary.remove).not.toHaveBeenCalled();
  });
  it('handles database outages and preflight without leaking details', async () => {
    const s = fixture({ enabled: vi.fn(async () => { throw new Error('private database error'); }) });
    expect(await (await handlePushTest(request(), s)).json()).toEqual({ error: 'service_unavailable' });
    const preflight = await handlePushTest(new Request('https://example.test', { method: 'OPTIONS', headers: { Origin: 'https://lacayroi.github.io' } }), s);
    expect(preflight.status).toBe(204); expect(preflight.headers.get('Access-Control-Allow-Origin')).toBe('https://lacayroi.github.io');
  });
});
it('recognizes stale VAPID keys and explains actionable email errors', () => {
  expect(pushKeyMatches(new Uint8Array([1,2]).buffer, new Uint8Array([1,2]))).toBe(true);
  expect(pushKeyMatches(new Uint8Array([1,3]).buffer, new Uint8Array([1,2]))).toBe(false);
  expect(pushKeyMatches(null, new Uint8Array([1,2]))).toBe(false);
  expect(loginErrorMessage('email_address_not_authorized')).toContain('cấu hình gửi email');
  expect(loginErrorMessage('over_email_send_rate_limit')).toContain('giới hạn');
});
