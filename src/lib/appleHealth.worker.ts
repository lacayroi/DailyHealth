import { readAppleHealth } from './appleHealth';

self.onmessage = async ({ data: file }: MessageEvent<File>) => {
  try {
    const movement = await readAppleHealth(file, /\.zip$/i.test(file.name));
    self.postMessage({ movement });
  } catch {
    self.postMessage({ error: 'Không đọc được bản xuất. Hãy chọn tệp ZIP của Sức khỏe hoặc tệp XML dữ liệu bên trong.' });
  }
};
