import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, chmodSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const ref = process.env.DAILYHEALTH_PROJECT_REF || 'elxxihainhbpamvieahc';
if (!/^[a-z]{20}$/.test(ref)) throw new Error('Invalid project reference');
const parse = text => Object.fromEntries(text.split(/\r?\n/).filter(s => /^[A-Z_]+=/.test(s)).map(s => [s.slice(0, s.indexOf('=')), s.slice(s.indexOf('=') + 1)]));
const privateConfig = parse(readFileSync(join(root, '.env.webpush.local'), 'utf8'));
if (!privateConfig.CRON_SECRET || !privateConfig.VAPID_PRIVATE_KEY) throw new Error('Run npm run setup:webpush first.');
function cli(args) {
  const result = spawnSync('npm', ['exec', '--yes', '--package=supabase', '--', 'supabase', ...args], { cwd: root, encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 });
  // CLI output can contain API keys or SQL literals; keep it out of terminals/logs.
  if (result.status !== 0) throw new Error(`Supabase ${args.slice(0, 2).join(' ')} failed; output suppressed to protect secrets.`);
  return result.stdout;
}
const keys = JSON.parse(cli(['projects', 'api-keys', `--remote=${ref}`, '--reveal', '--output', 'json']));
const key = keys.find(k => k.type === 'publishable')?.api_key || keys.find(k => k.name === 'anon')?.api_key;
if (!key || key.startsWith('sb_secret_')) throw new Error('No public browser key available');
const publicConfig = { VITE_SUPABASE_URL: `https://${ref}.supabase.co`, VITE_SUPABASE_PUBLISHABLE_KEY: key, VITE_VAPID_PUBLIC_KEY: privateConfig.VAPID_PUBLIC_KEY };
const publicPath = join(root, '.env.local');
const old = parse(readFileSync(publicPath, 'utf8'));
writeFileSync(publicPath, Object.entries({ ...old, ...publicConfig }).map(([k,v]) => `${k}=${v}`).join('\n') + '\n', { mode: 0o600 });
chmodSync(publicPath, 0o600);
if (process.argv.includes('--github')) {
  for (const [name, value] of Object.entries(publicConfig)) {
    const r = spawnSync('gh', ['variable', 'set', name, '--repo', 'lacayroi/DailyHealth'], { cwd: root, input: value, encoding: 'utf8' });
    if (r.status !== 0) throw new Error(`Cannot set GitHub public variable ${name}`);
  }
}
if (process.argv.includes('--deploy')) {
  cli(['db', 'push', `--remote=${ref}`, '--yes']);
  cli(['config', 'push', `--remote=${ref}`, '--yes']);
  cli(['secrets', 'set', `--remote=${ref}`, '--env-file', '.env.webpush.local', '--yes']);
  cli(['functions', 'deploy', 'daily-digest', 'push-test', `--remote=${ref}`, '--use-api', '--yes']);
}
const literal = value => "'" + value.replaceAll("'", "''") + "'";
const vault = (name, value) => `do $vault$ declare secret_id uuid; begin
  select id into secret_id from vault.secrets where name=${literal(name)};
  if secret_id is null then perform vault.create_secret(${literal(value)},${literal(name)});
  else perform vault.update_secret(secret_id,${literal(value)},${literal(name)}); end if;
end $vault$;`;
const sql = `begin;
create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;
create extension if not exists supabase_vault with schema vault;
${vault('health_dispatch_url', `${publicConfig.VITE_SUPABASE_URL}/functions/v1/daily-digest`)}
${vault('health_cron_secret', privateConfig.CRON_SECRET)}
select cron.schedule('health-dispatch-every-minute','* * * * *',$job$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name='health_dispatch_url'),
    headers := jsonb_build_object('Content-Type','application/json','Authorization','Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name='health_cron_secret')),
    body := '{}'::jsonb, timeout_milliseconds := 60000
  );
$job$);
commit;`;
const temp = mkdtempSync(join(tmpdir(), 'dailyhealth-cron-'));
try {
  const path = join(temp, 'setup.sql');
  writeFileSync(path, sql, { mode: 0o600 });
  cli(['db', 'query', `--remote=${ref}`, '--file', path, '--yes']);
} finally { rmSync(temp, { recursive: true, force: true }); }
console.log('Public app configuration and Vault-backed minute schedule configured. No secrets were printed.');
