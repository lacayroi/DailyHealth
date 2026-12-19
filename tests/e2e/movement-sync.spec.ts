import { test, expect } from '@playwright/test';

test('plays suggested songs as a continuous queue', async ({ page }) => {
  await page.route('https://www.youtube-nocookie.com/**', route => route.fulfill({ contentType: 'text/html', body: 'player' }));
  await page.goto('./');
  await page.getByRole('button', { name: /YouTube \/ Spotify/ }).click();
  await page.getByRole('button', { name: 'Phai dấu cuộc tình' }).click();
  await expect(page.locator('.stream-player iframe')).toHaveAttribute('src', /embed\/ptLFrU_zrEQ\?.*playlist=xI2NzMPJYmM,.*,ptLFrU_zrEQ$/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('creates a Shortcut code and shows received movement without importing a file', async ({ page }) => {
  test.skip(process.env.E2E_CLOUD !== '1', 'Requires a build with cloud configuration');
  const user = { id: '00000000-0000-0000-0000-000000000001', aud: 'authenticated', role: 'authenticated', email: 'fixture@example.invalid', app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() };
  const expires = Math.floor(Date.now() / 1000) + 7200;
  const token = [Buffer.from('{"alg":"HS256","typ":"JWT"}').toString('base64url'), Buffer.from(JSON.stringify({ sub: user.id, exp: expires, role: 'authenticated', aud: 'authenticated' })).toString('base64url'), 'fixture'].join('.');
  await page.addInitScript(session => localStorage.setItem('sb-elxxihainhbpamvieahc-auth-token', JSON.stringify(session)), { access_token: token, refresh_token: 'fixture-refresh', token_type: 'bearer', expires_in: 7200, expires_at: expires, user });
  let linked = false, received = false;
  await page.route('https://elxxihainhbpamvieahc.supabase.co/**', async route => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('/rpc/create_movement_link')) { linked = true; await route.fulfill({ json: 'f'.repeat(64) }); return; }
    if (path.endsWith('/health_movement_links')) { await route.fulfill({ json: linked ? [{ last_received_at: received ? new Date().toISOString() : null }] : [] }); return; }
    if (path.endsWith('/health_movement_days')) { await route.fulfill({ json: [{ day: '2026-12-18', source: 'Garmin', steps: 6543, distance_km: 4.2 }] }); return; }
    if (path.endsWith('/auth/v1/user')) { await route.fulfill({ json: user }); return; }
    await route.fulfill({ json: [] });
  });
  await page.goto('./');
  await page.getByRole('button', { name: 'Cập nhật tự động' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Tạo mã kết nối' }).click();
  await expect(dialog).toContainText('f'.repeat(64));
  await expect(dialog).toContainText('chưa nhận số liệu nào');
  await page.screenshot({ path: 'test-results/movement-sync-' + test.info().project.name + '.png' });
  received = true;
  await dialog.getByRole('button', { name: 'Kiểm tra lại' }).click();
  await expect(dialog).toContainText('Nhận gần nhất');
  await dialog.getByRole('button', { name: 'Đóng' }).click();
  await expect(page.locator('.walking-activity dd').first()).toHaveText('6.543');
  await page.reload();
  await expect(page.locator('.walking-activity dd').first()).toHaveText('6.543');
});
