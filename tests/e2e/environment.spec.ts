import { test, expect } from '@playwright/test';

test('cold, polluted day shows warm-clothes and mask advice', async ({ page }) => {
  const errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
  const time = ['2026-12-26', '2026-12-27'].flatMap(d => Array.from({ length: 24 }, (_, i) => `${d}T${String(i).padStart(2, '0')}:00`));
  const fill = (value: number) => time.map(() => value);
  await page.route('https://api.open-meteo.com/**', route => route.fulfill({ json: {
    current: { temperature_2m: 12, apparent_temperature: 9, relative_humidity_2m: 70, weather_code: 3, time: '2026-12-26T07:00' },
    hourly: { time, temperature_2m: fill(12), apparent_temperature: fill(9), relative_humidity_2m: fill(70), precipitation_probability: time.map(t => t.startsWith('2026-12-27') ? 80 : 0), weather_code: fill(3), uv_index: fill(2), wind_gusts_10m: fill(10) },
    daily: { temperature_2m_max: [14], temperature_2m_min: [9], uv_index_max: [2] } } }));
  await page.route('https://air-quality-api.open-meteo.com/**', route => route.fulfill({ json: { current: { us_aqi: 165, pm2_5: 80 }, hourly: { time, us_aqi: fill(165) } } }));
  await page.goto('./');
  await page.getByRole('button', { name: 'Chọn nơi ở', exact: true }).click();
  await page.getByRole('dialog').getByLabel('Thành phố').selectOption({ label: 'Hà Nội' });
  await page.getByRole('dialog').getByRole('button', { name: 'Lưu khu vực thời tiết' }).click();
  const card = page.getByRole('region', { name: 'Thời tiết nhắc bạn' });
  await expect(card.getByRole('heading', { level: 3 })).toHaveText(['Không khí xấu, nhớ đeo khẩu trang', 'Trời rét, giữ ấm kỹ', 'Trời âm u cả ngày']);
  await expect(card.getByText(/Ngày mai:.*mang ô/)).toBeVisible();
  await expect(page.getByText(/tập nhẹ trong nhà/)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: `test-results/environment-${test.info().project.name}.png` });
  expect(errors).toEqual([]);
});
