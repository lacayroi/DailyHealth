import { test, expect, type Page } from '@playwright/test';

test('email code signs in inside the installed-app flow and reports invalid codes', async ({ page }) => {
  test.skip(process.env.E2E_CLOUD !== '1', 'Requires a build with cloud configuration');
  const user = { id: '00000000-0000-0000-0000-000000000001', aud: 'authenticated', role: 'authenticated', email: 'otp@example.invalid', app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() };
  const expires = Math.floor(Date.now() / 1000) + 7200;
  const token = [Buffer.from('{"alg":"HS256","typ":"JWT"}').toString('base64url'), Buffer.from(JSON.stringify({ sub: user.id, exp: expires, role: 'authenticated', aud: 'authenticated' })).toString('base64url'), 'fixture'].join('.');
  let requested = false;
  await page.route('https://elxxihainhbpamvieahc.supabase.co/**', async route => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('/auth/v1/otp')) {
      expect(route.request().postDataJSON().email).toBe(user.email); requested = true;
      await route.fulfill({ json: {} }); return;
    }
    if (path.endsWith('/auth/v1/verify')) {
      const body = route.request().postDataJSON(); expect(body.email).toBe(user.email); expect(body.type).toBe('email');
      if (body.token !== '12345678') { await route.fulfill({ status: 403, json: { code: 'otp_expired', message: 'Invalid OTP' } }); return; }
      await route.fulfill({ json: { access_token: token, refresh_token: 'fixture-refresh', token_type: 'bearer', expires_in: 7200, expires_at: expires, user } }); return;
    }
    if (path.endsWith('/auth/v1/user')) { await route.fulfill({ json: user }); return; }
    if (path.endsWith('/health_records') || path.endsWith('/health_notification_settings')) { await route.fulfill({ json: [] }); return; }
    await route.fulfill({ status: 400, json: { message: 'Unexpected fixture request' } });
  });
  await page.goto('./#profile');
  await page.getByLabel('Email của bạn').fill(user.email);
  await page.getByRole('button', { name: 'Gửi email đăng nhập', exact: true }).click();
  await expect(page.getByText('Đã gửi email đăng nhập. Mở liên kết trên cùng trình duyệt hoặc nhập mã được cấp ngay trong app.', { exact: true })).toBeVisible();
  expect(requested).toBe(true);
  await page.getByText('Đăng nhập bằng mã trong email', { exact: true }).click();
  await page.getByLabel('Mã đăng nhập trong email').fill('00000000');
  await page.getByRole('button', { name: 'Xác nhận mã và đăng nhập' }).click();
  await expect(page.getByText(/Mã đăng nhập không hợp lệ hoặc đã hết hạn/)).toBeVisible();
  await page.getByLabel('Mã đăng nhập trong email').fill('12345678');
  await page.getByRole('button', { name: 'Xác nhận mã và đăng nhập' }).click();
  await expect(page.getByText(user.email, { exact: true })).toBeVisible();
  await expect(page.getByRole('checkbox', { name: /Đồng bộ khi app đang mở/ })).not.toBeChecked();
});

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

async function account(page: Page) {
  const uid = '00000000-0000-0000-0000-000000000001';
  const user = { id: uid, aud: 'authenticated', role: 'authenticated', email: 'fixture@example.invalid', app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() };
  const expires = Math.floor(Date.now() / 1000) + 7200;
  const token = [Buffer.from('{"alg":"HS256","typ":"JWT"}').toString('base64url'), Buffer.from(JSON.stringify({ sub: uid, exp: expires, role: 'authenticated', aud: 'authenticated' })).toString('base64url'), 'fixture'].join('.');
  await page.addInitScript(({ session }) => localStorage.setItem('sb-elxxihainhbpamvieahc-auth-token', JSON.stringify(session)), { session: { access_token: token, refresh_token: 'fixture-refresh', token_type: 'bearer', expires_in: 7200, expires_at: expires, user } });
  const server = { revision: 0, state: null as null | { profile: { name: string } }, saves: 0, down: false, loseReply: false };
  await page.route('https://elxxihainhbpamvieahc.supabase.co/**', async route => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('/auth/v1/user')) { await route.fulfill({ json: user }); return; }
    if (server.down) { await route.abort('internetdisconnected'); return; }
    if (path.endsWith('/rpc/save_health_record')) {
      const body = route.request().postDataJSON();
      if (body.p_expected_revision !== server.revision) { await route.fulfill({ status: 409, json: { code: '40001', message: 'revision_conflict' } }); return; }
      server.state = body.p_state; server.revision++; server.saves++;
      if (server.loseReply) { await route.abort('connectionreset'); return; }
      await route.fulfill({ json: server.revision }); return;
    }
    if (path.endsWith('/health_records')) { await route.fulfill({ json: server.state ? [{ state: server.state, revision: server.revision, updated_at: new Date().toISOString() }] : [] }); return; }
    if (path.endsWith('/health_notification_settings')) { await route.fulfill({ json: [{ enabled: true, digest_time: '06:15:00', medication_enabled: true, daily_enabled: false, environment_enabled: true, weekly_enabled: false, monthly_enabled: false, yearly_enabled: false }] }); return; }
    await route.fulfill({ status: 400, json: { message: 'Unexpected fixture request' } });
  });
  const box = page.getByRole('checkbox', { name: /Đồng bộ khi app đang mở/ });
  const rename = async (name: string) => { await page.getByLabel('Tên bạn muốn hiển thị').fill(name); await page.getByRole('button', { name: 'Lưu hồ sơ' }).click(); };
  await page.goto('./#profile'); await box.check(); await expect.poll(() => server.saves).toBe(1);
  await expect(page.getByText('Đã đồng bộ với tài khoản.')).toBeVisible();
  return { server, box, rename };
}

test('remembers sync after reopening, without needless saves, and forgets it when turned off', async ({ page }) => {
  test.skip(process.env.E2E_CLOUD !== '1', 'Requires a build with cloud configuration');
  const { server, box, rename } = await account(page);
  await page.reload(); await expect(box).toBeChecked(); await expect(page.getByText('Đã đồng bộ với tài khoản.')).toBeVisible();
  await page.waitForTimeout(1200); expect(server.saves).toBe(1);
  await rename('Sau khi mở lại'); await expect.poll(() => server.state?.profile.name).toBe('Sau khi mở lại');
  // The server saved it but the app never heard back.
  server.loseReply = true; await rename('Mất phản hồi'); await expect.poll(() => server.saves).toBe(3); server.loseReply = false;
  await page.reload(); await expect(page.getByText('Đã đồng bộ với tài khoản.')).toBeVisible(); await expect(box).toBeChecked();
  // Offline at start, then the network returns.
  server.down = true; await page.reload(); await expect(page.getByText(/tự tiếp tục khi có mạng/)).toBeVisible({ timeout: 15000 });
  await rename('Lúc mất mạng'); server.down = false; await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await expect.poll(() => server.state?.profile.name).toBe('Lúc mất mạng');
  await expect(page.getByLabel('Giờ bản tin, thời tiết và tổng kết')).toHaveValue('06:15');
  await expect(page.getByText('Đã đồng bộ với tài khoản.')).toBeVisible();
  await box.uncheck(); await page.reload();
  await expect(page.getByRole('button', { name: 'Tải hồ sơ từ tài khoản' })).toBeVisible(); await expect(box).not.toBeChecked();
});

test('a remembered sync never overwrites another device or empties the account', async ({ page }) => {
  test.skip(process.env.E2E_CLOUD !== '1', 'Requires a build with cloud configuration');
  const { server, box, rename } = await account(page);
  page.on('dialog', d => void d.accept());
  server.state = { ...server.state!, profile: { ...server.state!.profile, name: 'Từ máy khác' } }; server.revision++;
  await page.reload(); await expect(page.getByText(/thay đổi từ thiết bị khác nên đồng bộ đang tạm dừng/)).toBeVisible();
  await expect(box).not.toBeChecked(); await rename('Máy này'); await page.waitForTimeout(1200);
  expect(server.state!.profile.name).toBe('Từ máy khác');
  await page.getByRole('button', { name: 'Tải hồ sơ từ tài khoản' }).click();
  await expect(page.getByLabel('Tên bạn muốn hiển thị')).toHaveValue('Từ máy khác'); await expect(box).toBeChecked();
  await rename('Đã nối lại'); await expect.poll(() => server.state!.profile.name).toBe('Đã nối lại');
  // An unreadable local profile must not replace the cloud copy with an empty one.
  await expect(page.getByText('Đã đồng bộ với tài khoản.')).toBeVisible();
  const good = await page.evaluate(() => { const v = localStorage.getItem('suckhoe:health:v1')!; localStorage.setItem('suckhoe:health:v1', '{bad'); return v; });
  await page.reload(); await expect(page.getByText(/Không đọc được hồ sơ đã lưu/)).toBeVisible(); await page.waitForTimeout(1500);
  expect(server.state!.profile.name).toBe('Đã nối lại');
  await page.evaluate(v => localStorage.setItem('suckhoe:health:v1', v), good); await page.reload(); await expect(page.getByText('Đã đồng bộ với tài khoản.')).toBeVisible();
  await page.getByRole('button', { name: /^Xóa hồ sơ/ }).first().click();
  await page.getByRole('button', { name: 'Xác nhận xóa' }).click(); await page.waitForTimeout(1200);
  expect(server.state!.profile.name).toBe('Đã nối lại'); await expect(box).not.toBeChecked();
});
