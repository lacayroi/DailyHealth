import { test, expect } from '@playwright/test';

test('cloud synchronization persists after navigating away from profile and stops on a conflict', async ({ page }) => {
  test.skip(process.env.E2E_CLOUD !== '1', 'Requires a build with cloud configuration');
  const host = 'elxxihainhbpamvieahc.supabase.co';
  const uid = '00000000-0000-0000-0000-000000000001';
  const user = { id: uid, aud: 'authenticated', role: 'authenticated', email: 'fixture@example.invalid', app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() };
  const expires = Math.floor(Date.now() / 1000) + 7200;
  const token = [Buffer.from('{"alg":"HS256","typ":"JWT"}').toString('base64url'), Buffer.from(JSON.stringify({ sub: uid, exp: expires, role: 'authenticated', aud: 'authenticated' })).toString('base64url'), 'fixture'].join('.');
  await page.addInitScript(({ session }) => localStorage.setItem('sb-elxxihainhbpamvieahc-auth-token', JSON.stringify(session)), { session: { access_token: token, refresh_token: 'fixture-refresh', token_type: 'bearer', expires_in: 7200, expires_at: expires, user } });
  const writes: { medications: { name: string }[] }[] = [];
  let conflict = false;
  await page.route(`https://${host}/**`, async route => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith('/rpc/save_health_record')) {
      if (conflict) { await route.fulfill({ status: 409, json: { code: '40001', message: 'revision_conflict' } }); return; }
      writes.push(route.request().postDataJSON().p_state);
      await route.fulfill({ json: writes.length }); return;
    }
    if (url.pathname.endsWith('/health_records') || url.pathname.endsWith('/health_notification_settings')) { await route.fulfill({ json: [] }); return; }
    if (url.pathname.endsWith('/auth/v1/user')) { await route.fulfill({ json: user }); return; }
    await route.fulfill({ status: 400, json: { message: 'Unexpected fixture request' } });
  });
  await page.goto('./#profile');
  await expect(page.getByText(user.email, { exact: true })).toBeVisible();
  await page.getByRole('checkbox', { name: /Đồng bộ khi app đang mở/ }).check();
  await expect.poll(() => writes.length).toBe(1);
  // Click the in-app navigation: a page.goto would replace the entire session.
  await page.getByRole('button', { name: 'Lịch thuốc', exact: true }).last().click();
  await page.getByRole('button', { name: 'Thêm thuốc', exact: true }).first().click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Tên thuốc').fill('Thuốc thử đồng bộ');
  await dialog.getByLabel('Liều mỗi lần theo đơn').fill('Theo đơn');
  await dialog.getByRole('button', { name: 'Lưu lịch thuốc' }).click();
  await expect.poll(() => writes.at(-1)?.medications[0]?.name).toBe('Thuốc thử đồng bộ');
  conflict = true;
  await page.getByRole('button', { name: 'Hồ sơ', exact: true }).last().click();
  await page.getByLabel('Tên bạn muốn hiển thị').fill('Thử xung đột');
  await page.getByRole('button', { name: 'Lưu hồ sơ' }).click();
  await expect(page.getByText(/Có thay đổi từ thiết bị khác/)).toBeVisible();
  await expect(page.getByRole('checkbox', { name: /Đồng bộ khi app đang mở/ })).not.toBeChecked();
});
