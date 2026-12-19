export interface Song { id: string; title: string }

// Videos on the artists' or labels' own YouTube channels; checked as embeddable on 2026-12-19.
export const songGroups: { name: string; songs: Song[] }[] = [
  { name: 'Quang Vinh', songs: [
    { id: 'ysZzgYiHUVo', title: 'Miền cát trắng' },
    { id: 'ptLFrU_zrEQ', title: 'Phai dấu cuộc tình' },
    { id: 'xI2NzMPJYmM', title: 'Ngôi nhà hoa hồng (cùng Bảo Thy)' },
    { id: 'dbEvB0nBKno', title: 'Lạc mất dòng sông' },
    { id: 'JJrciUDRGL8', title: 'Những ngày xưa dấu yêu' },
    { id: 'p1N-ItAqpVc', title: 'Album Greatest Hits (44 phút)' },
  ] },
  { name: 'Nhạc trẻ 8x 9x', songs: [
    { id: 'ccCig7MGs_g', title: 'Kiếp ve sầu · Đan Trường' },
    { id: 'f5nRLKySaLQ', title: 'Tình thôi xót xa · Lam Trường' },
    { id: 'On81-1xvt8o', title: 'Ước gì · Mỹ Tâm' },
    { id: 'BUBgNFhgpUM', title: 'Thà rằng như thế · Ưng Hoàng Phúc' },
    { id: 'O1VMRDx3BCs', title: 'Ngày ấy bạn và tôi · Lynk Lee' },
    { id: 'tJ2measnTc0', title: 'Đường đến ngày vinh quang · Bức Tường' },
    { id: 'GHskQWBHAqA', title: 'Song ca Đan Trường, Cẩm Ly (52 phút)' },
    { id: 'KZwZeP5IA4o', title: 'Tuyển tập 30 bản ballad 8x 9x (2 giờ)' },
  ] },
  { name: 'Nhạc trẻ gần đây', songs: [
    { id: 'FN7ALfpGxiI', title: 'Nơi này có anh · Sơn Tùng M-TP' },
    { id: 'gJHSDZfJrRY', title: 'See tình · Hoàng Thùy Linh' },
    { id: 'ttd3hNNxfZw', title: 'Đâu chỉ riêng em · Mỹ Tâm' },
    { id: 'ZJWye6vG3vY', title: 'Ngọt ngào · Đông Nhi' },
    { id: 'X9rF43W9E-s', title: 'Như phút ban đầu · Noo Phước Thịnh' },
    { id: 'bs7u95QlCxs', title: 'Mãi mãi bên nhau · Noo Phước Thịnh' },
  ] },
];

/** Plays the song, then the rest of its group in order, starting over at the end. */
export function songLink(songs: Song[], id: string) {
  const at = songs.findIndex(song => song.id === id);
  const rest = [...songs.slice(at + 1), ...songs.slice(0, at)].map(song => song.id);
  return { platform: 'YouTube' as const, url: 'https://www.youtube.com/watch?v=' + id,
    embed: 'https://www.youtube-nocookie.com/embed/' + id + '?playsinline=1&autoplay=1&loop=1&playlist=' + [...rest, id].join(',') };
}

export const spotifySearch = (group: string, title: string) => 'https://open.spotify.com/search/'
  + encodeURIComponent((title.replace(/\(.*?\)|·/g, ' ') + (group === 'Quang Vinh' ? ' Quang Vinh' : '')).replace(/\s+/g, ' ').trim());
