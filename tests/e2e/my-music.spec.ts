import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';

test('keeps personal songs on the device, advances between them and exposes lock-screen controls', async ({ page }) => {
  const buffer = await readFile('public/music/ven-ho.mp3');
  await page.goto('./');
  await page.getByLabel('Thêm nhạc từ máy').setInputFiles(['Bài một.mp3', 'Bài hai.mp3'].map(name => ({ name, mimeType: 'audio/mpeg', buffer })));
  const select = page.getByLabel('Chọn bản nhạc');
  const title = () => select.evaluate(s => (s as HTMLSelectElement).selectedOptions[0].text);
  await expect.poll(title).toBe('Bài hai');
  await page.getByRole('button', { name: 'Phát nhạc', exact: true }).click();
  const position = () => page.locator('audio').evaluate(a => { const p = a as HTMLAudioElement; return !p.paused && p.currentSrc.startsWith('blob:') && p.currentTime > 0; });
  await expect.poll(position).toBe(true);
  expect(await page.evaluate(() => navigator.mediaSession.metadata?.title)).toBe('Bài hai');
  await page.locator('audio').evaluate(a => { const p = a as HTMLAudioElement; p.currentTime = p.duration - 0.2; });
  await expect.poll(title).toBe('Bài một');
  await expect.poll(position).toBe(true);
  expect(await page.evaluate(() => navigator.mediaSession.metadata?.title)).toBe('Bài một');
  await page.reload();
  await expect.poll(title).toBe('Bài một');
  await page.locator('.walking-music').screenshot({ path: 'test-results/my-music-' + test.info().project.name + '.png' });
  page.on('dialog', d => void d.accept());
  await page.getByRole('button', { name: 'Xóa bài này' }).click();
  await expect.poll(title).toBe('Bài hai');
  await page.getByRole('button', { name: /YouTube \/ Spotify/ }).click();
  await expect(page.getByRole('link', { name: 'Tìm Miền cát trắng trên Spotify' })).toHaveAttribute('href', 'https://open.spotify.com/search/' + encodeURIComponent('Miền cát trắng Quang Vinh'));
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
