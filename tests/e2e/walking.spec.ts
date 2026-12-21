import { test, expect } from '@playwright/test';
import { BlobWriter, TextReader, ZipWriter } from '@zip.js/zip.js';

test('previews and replaces Garmin movement from a Health ZIP without touching the diary', async ({ page }) => {
  const zip = new ZipWriter(new BlobWriter(), { useWebWorkers: false });
  await zip.add('apple_health_export/export_cda.xml', new TextReader('<ClinicalDocument/>'));
  await zip.add('apple_health_export/export.xml', new TextReader('<HealthData><Record type="HKQuantityTypeIdentifierStepCount" sourceName="Connect" unit="count" value="427" startDate="2026-12-15 10:00:00 +0700"/></HealthData>'));
  const buffer = Buffer.from(await (await zip.close()).arrayBuffer());
  await page.goto('./');
  for (let i = 0; i < 2; i++) {
    await page.getByRole('button', { name: 'Nhập từ Apple Health' }).click();
    await page.getByLabel(/Bản xuất Apple Health/).setInputFiles({ name: 'export.zip', mimeType: 'application/zip', buffer });
    await expect(page.getByRole('dialog')).toContainText('427');
    await page.getByRole('button', { name: 'Lưu dữ liệu vận động' }).click();
    await page.reload();
    await expect(page.locator('.walking-activity dd').first()).toHaveText('427');
    await expect(page.getByRole('button', { name: 'Ghi nhận hôm nay' })).toBeVisible();
  }
});

test('plays bundled walking music offline, switches track and retains opening preferences', async ({ page, context }) => {
  await page.goto('./');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) await new Promise<void>(r => navigator.serviceWorker.addEventListener('controllerchange', () => r(), { once: true }));
  });
  await context.setOffline(true);
  await page.getByRole('checkbox', { name: 'Phát nhạc khi mở app' }).check();
  await expect(page.getByRole('button', { name: 'Tạm dừng' })).toBeVisible();
  await page.getByLabel('Chọn bản nhạc').selectOption('ven-ho');
  await expect.poll(() => page.locator('audio').evaluate(a => a instanceof HTMLAudioElement && a.currentSrc.endsWith('ven-ho.mp3') && !a.paused && a.currentTime > 0)).toBe(true);
  const audio = page.locator('audio');
  const seek = page.getByRole('slider', { name: 'Tua bản nhạc' });
  await expect(seek).toBeEnabled();
  await page.getByRole('button', { name: 'Tạm dừng' }).click();
  await seek.click();
  const fractionPlayed = await audio.evaluate(a => { const player = a as HTMLAudioElement; return player.currentTime / player.duration; });
  expect(fractionPlayed).toBeGreaterThan(0.45);
  expect(fractionPlayed).toBeLessThan(0.55);
  await page.getByRole('button', { name: 'Phát nhạc', exact: true }).click();
  await audio.evaluate(a => { const player = a as HTMLAudioElement; player.currentTime = player.duration - 0.2; });
  await expect(page.getByLabel('Chọn bản nhạc')).toHaveValue('gio-chieu');
  await page.getByRole('button', { name: 'Bài trước' }).click();
  await expect(page.getByLabel('Chọn bản nhạc')).toHaveValue('ven-ho');
  await page.getByLabel('Lặp một bài').check();
  await expect(audio).toHaveJSProperty('loop', true);
  await page.getByRole('button', { name: 'Báo cáo', exact: true }).last().click();
  await page.getByRole('button', { name: 'Tạm dừng' }).click();
  await page.goto('./#today');
  await page.reload();
  await expect(page.getByRole('checkbox', { name: 'Phát nhạc khi mở app' })).toBeChecked();
  await expect(page.getByLabel('Lặp một bài')).toBeChecked();
  await expect(page.getByLabel('Chọn bản nhạc')).toHaveValue('ven-ho');
  expect(await page.evaluate(async () => {
    const res = await fetch('music/ven-ho.mp3', { headers: { Range: 'bytes=0-1' } });
    return [res.status, (await res.arrayBuffer()).byteLength];
  })).toEqual([206, 2]);
});
