import { generateKeyPairSync, randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync, chmodSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const root = fileURLToPath(new URL('../', import.meta.url));
const privateFile = `${root}.env.webpush.local`;
const publicFile = `${root}.env.local`;
const parse = value => Object.fromEntries(value.split(/\r?\n/).filter(line => /^[A-Z_]+=/.test(line)).map(line => [line.slice(0, line.indexOf('=')), line.slice(line.indexOf('=') + 1)]));
let values;
if (existsSync(privateFile)) {
  values = parse(readFileSync(privateFile, 'utf8'));
  if (!values.VAPID_PUBLIC_KEY || !values.VAPID_PRIVATE_KEY || !values.CRON_SECRET)
    throw new Error('Existing Web Push configuration is incomplete. Preserve it and repair it instead of silently rotating keys.');
} else {
  const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const jwk = privateKey.export({ format: 'jwk' });
  values = {
    VAPID_PUBLIC_KEY: Buffer.concat([Buffer.from([4]), Buffer.from(jwk.x, 'base64url'), Buffer.from(jwk.y, 'base64url')]).toString('base64url'),
    VAPID_PRIVATE_KEY: jwk.d,
    VAPID_SUBJECT: 'https://lacayroi.github.io/DailyHealth/',
    CRON_SECRET: randomBytes(32).toString('hex'),
    APP_ORIGINS: 'https://lacayroi.github.io',
  };
  writeFileSync(privateFile, '# Private server configuration. Never commit or expose in VITE_* variables.\n' + Object.entries(values).map(([k, v]) => `${k}=${v}`).join('\n') + '\n', { mode: 0o600, flag: 'wx' });
}
chmodSync(privateFile, 0o600);
let frontend = existsSync(publicFile) ? readFileSync(publicFile, 'utf8') : '';
const line = `VITE_VAPID_PUBLIC_KEY=${values.VAPID_PUBLIC_KEY}`;
frontend = /^VITE_VAPID_PUBLIC_KEY=.*$/m.test(frontend) ? frontend.replace(/^VITE_VAPID_PUBLIC_KEY=.*$/m, line) : frontend.trimEnd() + '\n' + line + '\n';
writeFileSync(publicFile, frontend.trimStart(), { mode: 0o600 });
chmodSync(publicFile, 0o600);
if (process.argv.includes('--github')) {
  const result = spawnSync('gh', ['variable', 'set', 'VITE_VAPID_PUBLIC_KEY', '--repo', 'lacayroi/DailyHealth'], { cwd: root, input: values.VAPID_PUBLIC_KEY, encoding: 'utf8' });
  if (result.status !== 0) throw new Error('Cannot update the public GitHub variable. Check GitHub CLI authentication. Private keys were preserved locally.');
  console.log('GitHub public VAPID variable configured.');
}
console.log('Web Push keys prepared; existing keys were preserved. Private configuration is in the ignored .env.webpush.local (mode 0600).');
