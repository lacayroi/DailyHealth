import { test, expect } from '@playwright/test';

test('real profile, check-in, medication, diary, backup and persistence', async ({ page }) => {
  const errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto('./');
  await expect(page.getByRole('heading', { name: /Chào bạn/ })).toBeVisible();
  await page.getByRole('button', { name: 'Ghi nhận hôm nay', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Giấc ngủ đêm trước (giờ)').fill('6.5');
  await dialog.getByRole('button', { name: 'Khá tốt', exact: true }).click();
  await dialog.getByLabel('Điều bạn muốn ghi nhớ').fill('Ghi nhận kiểm thử');
  await dialog.getByRole('button', { name: 'Lưu ghi nhận', exact: true }).click();
  await expect(page.getByRole('article').filter({ hasText: 'Giấc ngủ đêm qua' }).locator('.metric-value')).toContainText('6,5');
  await page.goto('./#medications');
  await page.getByRole('button', { name: 'Thêm thuốc', exact: true }).first().click();
  await dialog.getByLabel('Tên thuốc').fill('Thuốc kiểm thử theo đơn');
  await dialog.getByLabel('Liều mỗi lần theo đơn').fill('Liều theo đơn');
  await dialog.getByLabel('Giờ uống 1').fill('00:00');
  await dialog.getByRole('button', { name: 'Lưu lịch thuốc' }).click();
  await page.getByRole('button', { name: 'Đã uống', exact: true }).click();
  await expect(page.getByText('1/1 đã uống')).toBeVisible();
  await page.reload(); await expect(page.getByText('1/1 đã uống')).toBeVisible();
  await page.goto('./#journal');
  await expect(page.getByText('Ghi nhận kiểm thử')).toBeVisible();
  await page.getByRole('button', { name: 'Ghi nhận cơn', exact: true }).click();
  await dialog.getByLabel('Thời lượng ước tính (phút)').fill('1');
  await dialog.getByLabel('Mô tả & bối cảnh').fill('Mô tả kiểm thử');
  await dialog.getByRole('button', { name: 'Lưu ghi nhận cơn' }).click();
  await expect(page.getByText('Mô tả kiểm thử')).toBeVisible();
  await page.goto('./#reports');
  await expect(page.getByRole('article').filter({ hasText: 'Liều xác nhận đã uống' }).locator('.metric-value')).toContainText('100');
  for (const period of ['Tháng', 'Quý', 'Năm', 'Tuần']) await page.getByRole('button', { name: period, exact: true }).click();
  const csv = page.waitForEvent('download'); await page.getByRole('button', { name: 'Xuất CSV' }).click(); expect((await csv).suggestedFilename()).toMatch(/\.csv$/);
  await page.goto('./#profile');
  await page.getByLabel('Tên bạn muốn hiển thị').fill('Nguyễn An');
  await page.getByRole('button', { name: 'Lưu hồ sơ' }).click();
  const backup = page.waitForEvent('download'); await page.getByRole('button', { name: 'Tải bản sao JSON' }).click(); expect((await backup).suggestedFilename()).toMatch(/\.json$/);
  await page.reload(); await expect(page.getByLabel('Tên bạn muốn hiển thị')).toHaveValue('Nguyễn An');
  await page.screenshot({ path: `test-results/profile-${test.info().project.name}.png`, fullPage: true });
  expect(errors).toEqual([]);
});

test('location uses live API results, handles error and emergency is accessible', async ({ page }) => {
  await page.route('https://api.open-meteo.com/**', route => route.fulfill({ json: { current: { temperature_2m: 29, apparent_temperature: 31, relative_humidity_2m: 70, weather_code: 2, time: '2026-12-15T10:00' }, hourly: { time: ['2026-12-15T10:00', '2026-12-15T11:00'], temperature_2m: [29, 30] }, daily: { temperature_2m_max: [31], temperature_2m_min: [24], uv_index_max: [7] } } }));
  await page.route('https://air-quality-api.open-meteo.com/**', route => route.fulfill({ json: { current: { us_aqi: 48, pm2_5: 12 } } }));
  await page.goto('./');
  await page.getByRole('button', { name: 'Chọn vị trí', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Lưu khu vực thời tiết' }).click();
  await expect(page.getByText('US AQI 48', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Mở hướng dẫn hỗ trợ khẩn cấp' }).click();
  await expect(page.getByRole('dialog').getByText(/Không ghì giữ/)).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: 'Đóng', exact: true }).click();
  await page.route('https://api.open-meteo.com/**', route => route.fulfill({ status: 503, body: 'Unavailable' }));
  await page.getByRole('button', { name: 'Tải lại thời tiết' }).click();
  await expect(page.getByText('Chưa tải được thời tiết. Vui lòng thử lại sau.')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test('installed assets support offline reload', async ({ page, context }) => {
  await page.goto('./');
  await page.evaluate(async () => { await navigator.serviceWorker.ready; if (!navigator.serviceWorker.controller) await new Promise<void>(resolve => navigator.serviceWorker.addEventListener('controllerchange', () => resolve(), { once: true })); });
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading', { name: /Chào bạn/ })).toBeVisible();
  await expect(page.getByText(/Bạn đang ngoại tuyến/)).toBeVisible();
  await page.getByRole('button', { name: 'Ghi nhận hôm nay', exact: true }).click();
  await page.getByRole('dialog').getByLabel('Giấc ngủ đêm trước (giờ)').fill('8');
  await page.getByRole('button', { name: 'Lưu ghi nhận', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Cập nhật hôm nay', exact: true })).toBeVisible();
  await context.setOffline(false);
});

test('demo never replaces real records and invalid backups do not overwrite data', async ({ page }) => {
  await page.goto('./#profile');
  await page.getByLabel('Tên bạn muốn hiển thị').fill('Hồ sơ thật');
  await page.getByRole('button', { name: 'Lưu hồ sơ' }).click();
  await page.getByRole('button', { name: 'Xem bản minh họa', exact: true }).click();
  await expect(page.getByLabel('Tên bạn muốn hiển thị')).toHaveValue('Minh An');
  await page.getByLabel('Tên bạn muốn hiển thị').fill('Thay đổi mẫu');
  await page.getByRole('button', { name: 'Lưu hồ sơ' }).click();
  await page.getByRole('button', { name: 'Về hồ sơ thật', exact: true }).last().click();
  await expect(page.getByLabel('Tên bạn muốn hiển thị')).toHaveValue('Hồ sơ thật');
  await page.locator('input[type=file]').setInputFiles({ name: 'bad-backup.json', mimeType: 'application/json', buffer: Buffer.from('{"version":1,"profile":{}}') });
  await expect(page.getByRole('status')).toContainText('Không khôi phục được');
  await page.reload();
  await expect(page.getByLabel('Tên bạn muốn hiển thị')).toHaveValue('Hồ sơ thật');
});
