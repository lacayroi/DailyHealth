import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const path = join(root, '.env.smtp.local');
if (!existsSync(path)) {
  writeFileSync(path, '# Private Gmail SMTP configuration; never commit or paste into chat.\n# Use a Google app password, not your Google account password.\nSMTP_GMAIL_ADDRESS=\nSMTP_GMAIL_APP_PASSWORD=\n', { mode: 0o600, flag: 'wx' });
}
chmodSync(path, 0o600);
if (process.argv.includes('--prepare')) { console.log('Private .env.smtp.local prepared (0600); existing values preserved.'); process.exit(0); }
const config = Object.fromEntries(readFileSync(path, 'utf8').split(/\r?\n/).filter(s => /^[A-Z_]+=/.test(s)).map(s => [s.slice(0,s.indexOf('=')),s.slice(s.indexOf('=')+1).trim()]));
const email = config.SMTP_GMAIL_ADDRESS || '', password = (config.SMTP_GMAIL_APP_PASSWORD || '').replace(/\s/g, '');
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !/^[a-zA-Z0-9]{16}$/.test(password)) throw new Error('Fill SMTP_GMAIL_ADDRESS and the 16-character Google app password in .env.smtp.local. No values were printed.');
if (process.argv.includes('--check')) { console.log('Local Gmail SMTP fields are complete. No remote changes or email sent.'); process.exit(0); }
const ref = process.env.DAILYHEALTH_PROJECT_REF || 'elxxihainhbpamvieahc';
if (!/^[a-z]{20}$/.test(ref)) throw new Error('Invalid project reference');
const temp = mkdtempSync(join(tmpdir(), 'dailyhealth-smtp-'));
try {
  mkdirSync(join(temp, 'supabase'));
  const toml = `project_id = "DailyHealth"
[auth.rate_limit]
email_sent = 30
[auth.email.smtp]
enabled = true
host = "smtp.gmail.com"
port = 587
user = ${JSON.stringify(email)}
pass = ${JSON.stringify(password)}
admin_email = ${JSON.stringify(email)}
sender_name = "DailyHealth"
`;
  writeFileSync(join(temp, 'supabase/config.toml'), toml, { mode: 0o600 });
  const args = ['exec','--yes','--package=supabase','--','supabase','config','push',`--remote=${ref}`,'--workdir',temp,'--yes'];
  const result = spawnSync('npm', args, { cwd: root, encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 });
  if (result.status !== 0) throw new Error('SMTP configuration failed; CLI output suppressed to protect the app password. Local private configuration preserved.');
  // The free tier permits custom email templates once custom SMTP is active.
  mkdirSync(join(temp, 'supabase/templates'));
  writeFileSync(join(temp, 'supabase/templates/login.html'), readFileSync(join(root, 'supabase/templates/login.html')), { mode: 0o600 });
  const templates = readFileSync(join(root, 'supabase/auth-email.toml'), 'utf8');
  writeFileSync(join(temp, 'supabase/config.toml'), toml + '\n[auth.email]\notp_length = 8\notp_expiry = 1800\n' + templates, { mode: 0o600 });
  const emailConfig = spawnSync('npm', args, { cwd: root, encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 });
  if (emailConfig.status !== 0) throw new Error('Gmail SMTP was configured, but OTP email template setup failed. CLI output suppressed. Run setup:gmail again after checking the project SMTP settings.');
  console.log('Gmail SMTP and eight-digit OTP email templates configured on Supabase, sender DailyHealth, rate limit 30/hour. No email was sent. Request an email from the app to test delivery.');
} finally { rmSync(temp, { recursive: true, force: true }); }
