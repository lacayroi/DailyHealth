import { test, expect } from '@playwright/test';

test('appearance follows system, manual choice persists, and completed periods are selectable', async ({page}) => {
  await page.emulateMedia({colorScheme:'dark'});
  await page.goto('./#profile');
  await expect(page.locator('html')).toHaveAttribute('data-theme','dark');
  await page.getByLabel('Chế độ hiển thị').selectOption('light');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme','light');
  await page.getByLabel('Chế độ hiển thị').selectOption('system');
  await expect(page.locator('html')).toHaveAttribute('data-theme','dark');
  await page.emulateMedia({colorScheme:'light'});
  await expect(page.locator('html')).toHaveAttribute('data-theme','light');
  await page.goto('./#reports');
  await expect(page.getByRole('heading', {name:'Đánh giá 7 ngày đã qua'})).toBeVisible();
  await page.getByRole('button', {name:'Tháng', exact:true}).click();
  await expect(page.getByRole('heading', {name:'Đánh giá 30 ngày đã qua'})).toBeVisible();
  await page.getByLabel('Kết thúc kỳ đánh giá').fill('2025-03-01');
  await expect(page.locator('.period-review')).toContainText('31/1/2025');
});

test('local library and external players switch without overlapping audio', async ({page}) => {
  await page.route('https://www.youtube-nocookie.com/**', route => route.fulfill({contentType:'text/html',body:'<title>player</title>'}));
  await page.route('https://open.spotify.com/embed/**', route => route.fulfill({contentType:'text/html',body:'<title>player</title>'}));
  await page.goto('./');
  await expect(page.getByLabel('Chọn bản nhạc').locator('option')).toHaveCount(9);
  await page.getByLabel('Chọn bản nhạc').selectOption('ban-mai');
  await page.getByRole('button', {name:'Phát nhạc', exact:true}).click();
  await expect(page.getByRole('button', {name:'Tạm dừng'})).toBeVisible();
  await page.getByRole('button', {name:'YouTube / Spotify'}).click();
  expect(await page.locator('audio').evaluate(a => (a as HTMLAudioElement).paused)).toBe(true);
  const input = page.getByLabel('Liên kết bài hoặc danh sách phát');
  const submit = page.getByRole('button', {name:'Mở trình phát'});
  await input.fill('https://example.org/'); await submit.click();
  await expect(page.getByRole('alert')).toContainText('liên kết chia sẻ');
  await input.fill('https://youtu.be/M7lc1UVf-VE'); await submit.click();
  await expect(page.getByTitle('Trình phát YouTube')).toHaveAttribute('src',/youtube-nocookie/);
  await input.fill('https://open.spotify.com/track/0Lr4kGOYn9l83EjuK6ZFQ'); await submit.click();
  await expect(page.getByTitle('Trình phát Spotify')).toHaveAttribute('src',/open.spotify.com\/embed/);
  await page.getByRole('button', {name:'Thư viện (9)'}).click();
  await expect(page.locator('iframe')).toHaveCount(0);
});
