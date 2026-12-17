import { describe, expect, it } from 'vitest';
import { emptyData, periodDates } from '../src/lib/model';
import { periodReview } from '../src/lib/periodReview';
import { parseMusicLink } from '../src/lib/musicLink';

describe('complete-period reviews', () => {
  it.each([7, 30])('compares adjacent %i-day periods, covers partial samples and includes real zeros', days => {
    const data = emptyData();
    const dates = periodDates(days * 2, '2027-01-03');
    const minimum = Math.ceil(days / 2);
    const selected = [...dates.slice(0, minimum), ...dates.slice(days, days + minimum)];
    data.movement = Object.fromEntries(selected.map(d => [d, { steps: { value: d < dates[days] ? 0 : 250, source: 'Garmin' } }]));
    data.movement['2027-01-04'] = { steps: { value: 20000, source: 'iPhone' } };
    const review = () => periodReview(data, days, '2027-01-03').measures[0];
    expect(review()).toMatchObject({ current: { count: minimum, mean: 250 }, previous: { count: minimum, mean: 0 }, change: 250 });
    delete data.movement[dates[0]];
    expect(review().change).toBe(null);
    expect(periodReview(data, days, '2027-01-03').measures[3].current.mean).toBeNull();
  });
});

describe('online music', () => {
  it.each(['https://youtu.be/M7lc1UVf-VE?si=abc','https://music.youtube.com/watch?v=M7lc1UVf-VE'])('embeds shared video %s', url => {
    expect(parseMusicLink(url)?.embed).toBe('https://www.youtube-nocookie.com/embed/M7lc1UVf-VE?playsinline=1');
  });
  it('accepts playlists and localised Spotify links and strips tracking', () => {
    expect(parseMusicLink('https://www.youtube.com/playlist?list=PL1234')?.embed).toContain('videoseries');
    expect(parseMusicLink('https://open.spotify.com/intl-de/album/1234567890123456789012?si=x')?.embed).toBe('https://open.spotify.com/embed/album/1234567890123456789012');
  });
  it.each(['https://notyoutube.com/watch?v=M7lc1UVf-VE','https://youtube.com@other.org','http://youtu.be/M7lc1UVf-VE','https://open.spotify.com/track/','https://www.youtube.com/feed'])('rejects invalid link %s', url => expect(parseMusicLink(url)).toBeNull());
});
