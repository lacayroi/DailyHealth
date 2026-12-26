// Remembers, per account on this device, that the user turned sync on and which cloud revision this
// device last held. The revision is what lets the app resume without overwriting another device.
export interface SyncChoice { revision: number; saved: string; pending?: string; }
export const STOP_SYNC_EVENT = 'suckhoe:stop-sync';
const PREFIX = 'suckhoe:sync:';

/** Same value for the same content, whatever the key order (Postgres jsonb reorders keys). */
export function fingerprint(value: unknown): string {
  const sorted = (v: unknown): unknown => Array.isArray(v) ? v.map(sorted) : v && typeof v === 'object'
    ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0).map(([k, x]) => [k, sorted(x)])) : v;
  const text = JSON.stringify(sorted(JSON.parse(JSON.stringify(value))));
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  return `${text.length}-${(a >>> 0).toString(36)}-${(b >>> 0).toString(36)}`;
}
export function readChoice(userId: string): SyncChoice | null {
  try {
    const v = JSON.parse(localStorage.getItem(PREFIX + userId) || 'null');
    return v && Number.isInteger(v.revision) && v.revision >= 0 && typeof v.saved === 'string' ? v : null;
  } catch { return null; }
}
export function writeChoice(userId: string, choice: SyncChoice) {
  try { localStorage.setItem(PREFIX + userId, JSON.stringify(choice)); } catch { /* Sync still works until the app closes. */ }
}
export function clearChoice(userId: string) { try { localStorage.removeItem(PREFIX + userId); } catch { /* Nothing stored. */ } }
export function clearAllChoices() {
  try { for (const key of Object.keys(localStorage)) if (key.startsWith(PREFIX)) localStorage.removeItem(key); } catch { /* Nothing stored. */ }
}
/**
 * resume: the cloud copy is the one this device last saved. ours: a save reached the server but its reply was lost.
 * changed: someone else wrote it, so the user has to choose. `remoteState` is only needed when revisions differ.
 */
export function resumeDecision(choice: SyncChoice, remoteRevision: number, remoteState: unknown, local: string): 'resume' | 'ours' | 'changed' {
  if (remoteRevision === choice.revision) return 'resume';
  if (!remoteState) return 'changed';
  const remote = fingerprint(remoteState);
  return remote === choice.pending || remote === local ? 'ours' : 'changed';
}
