import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Session } from '@supabase/supabase-js';
import { Bell, Cloud, Download, LogOut, Mail, ShieldCheck } from 'lucide-react';
import { cloud, vapidPublicKey, applicationServerKey } from '../lib/cloud';
import { isAppData, type AppData } from '../lib/model';
import { SHARED_LOCATION } from '../lib/environment';
import { MovementSync, useMovementSync } from './MovementSync';
import { Modal } from './ui';
import type { MovementHistory } from '../lib/movement';
import { clearChoice, fingerprint, readChoice, resumeDecision, STOP_SYNC_EVENT, writeChoice, type SyncChoice } from '../lib/syncChoice';
import { loginErrorMessage, pushKeyMatches, pushTestErrorMessage, readyServiceWorker } from '../lib/push';

const RESUME_LATER = 'Chưa kết nối được tài khoản. Đồng bộ sẽ tự tiếp tục khi có mạng.';
interface SavedSettings { enabled: boolean; digest_time: string; medication_enabled: boolean; daily_enabled: boolean; environment_enabled: boolean; weekly_enabled: boolean; monthly_enabled: boolean; yearly_enabled: boolean; }

export default function CloudPanel({ data, blocked, isDemo, restore, notify, container, mergeMovement, autoMovement, closeAutoMovement, openAccount }: { mergeMovement: (history: MovementHistory) => void; autoMovement: boolean; closeAutoMovement: () => void; openAccount: () => void; data: AppData; blocked: boolean; isDemo: boolean; restore: (d: AppData) => void; notify: (s: string) => void; container: HTMLElement | null }) {
  const [session, setSession] = useState<Session | null>(null), [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [busy, setBusy] = useState(false), [loading, setLoading] = useState(true), [sync, setSync] = useState(false);
  const [syncStatus, setSyncStatus] = useState(''), [remoteDate, setRemoteDate] = useState('');
  const [pushOn, setPushOn] = useState(false), [dailyTime, setDailyTime] = useState('07:00');
  const [remoteReady, setRemoteReady] = useState(false), [deviceReady, setDeviceReady] = useState(false);
  const [choices, setChoices] = useState({ medication: true, daily: true, environment: true, weekly: false, monthly: false, yearly: false });
  const revision = useRef(0), serial = useRef<Promise<void>>(Promise.resolve()), lastSaved = useRef('');
  const account = useRef(''), syncAllowed = useRef(false);
  // `choice` is what this tab last knew; it is not re-read, so another tab's save counts as a change.
  const choice = useRef<SyncChoice | null>(null), latest = useRef(data); latest.current = data;
  const [waiting, setWaiting] = useState(false), [attempt, setAttempt] = useState(0);
  const settingsLoaded = useRef(false);
  function applySettings(s: SavedSettings | null) {
    settingsLoaded.current = true;
    if (!s) return;
    setDailyTime(s.digest_time.slice(0, 5)); setChoices({ medication: s.medication_enabled, daily: s.daily_enabled, environment: s.environment_enabled, weekly: s.weekly_enabled, monthly: s.monthly_enabled, yearly: s.yearly_enabled }); setPushOn(s.enabled);
  }
  function remember(userId: string, next: SyncChoice) { choice.current = next; writeChoice(userId, next); }
  function forget() { syncAllowed.current = false; choice.current = null; clearChoice(account.current); setSync(false); setWaiting(false); }
  const movementSync = useMovementSync(session, isDemo, mergeMovement);
  useEffect(() => {
    if (!cloud) { setLoading(false); return; }
    cloud.auth.getSession().then(({ data, error }) => { if (error) setSyncStatus('Phiên đăng nhập chưa sẵn sàng. Hãy đăng nhập lại.'); setSession(data.session); }).catch(() => setSyncStatus('Chưa đọc được phiên đăng nhập.'));
    const { data: listener } = cloud.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => { syncAllowed.current = false; account.current = ''; listener.subscription.unsubscribe(); };
  }, []);
  useEffect(() => {
    syncAllowed.current = false;
    setSync(false); setPushOn(false); setRemoteReady(false); setDeviceReady(false); revision.current = 0; lastSaved.current = ''; setRemoteDate(''); setSyncStatus('');
    account.current = session?.user.id || '';
    settingsLoaded.current = false;
    choice.current = session ? readChoice(session.user.id) : null; setWaiting(!!choice.current);
    if (!session || !cloud) { setLoading(false); return; }
    let active = true; setLoading(true);
    Promise.all([
      cloud.from('health_records').select('revision,updated_at').eq('user_id', session.user.id).maybeSingle(),
      cloud.from('health_notification_settings').select('*').eq('user_id', session.user.id).maybeSingle(),
    ]).then(([record, settings]) => {
      if (!active) return;
      if (record.error || settings.error) { setSyncStatus(choice.current ? RESUME_LATER : 'Chưa kết nối được kho dữ liệu. Kiểm tra cấu hình máy chủ.'); return; }
      // A slow reply must not roll back the revision of a sync that has already resumed.
      if (!syncAllowed.current) { revision.current = record.data?.revision || 0; setRemoteDate(record.data?.updated_at || ''); }
      setRemoteReady(true);
      applySettings(settings.data);
    }).catch(() => { if (active) setSyncStatus(choice.current ? RESUME_LATER : 'Không kết nối được tài khoản.'); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [session?.user.id]);
  useEffect(() => {
    const stop = () => forget();
    window.addEventListener(STOP_SYNC_EVENT, stop);
    return () => window.removeEventListener(STOP_SYNC_EVENT, stop);
  }, []);
  // Retry a remembered sync when the network or the app comes back, and once a minute while open.
  useEffect(() => {
    if (!waiting) return;
    const retry = () => { if (navigator.onLine && !document.hidden) setAttempt(n => n + 1); };
    window.addEventListener('online', retry); document.addEventListener('visibilitychange', retry);
    const timer = setInterval(retry, 60000);
    return () => { window.removeEventListener('online', retry); document.removeEventListener('visibilitychange', retry); clearInterval(timer); };
  }, [waiting]);
  useEffect(() => {
    if (!waiting || !session || !cloud || isDemo || blocked) return;
    const userId = session.user.id, client = cloud;
    let active = true;
    (async () => {
      const known = choice.current;
      if (!known) return;
      const remote = await client.from('health_records').select('revision,updated_at').eq('user_id', userId).maybeSingle();
      if (remote.error) throw remote.error;
      // Without this, a start without network would show default choices and saving them would replace the real ones.
      const settings = settingsLoaded.current ? null : await client.from('health_notification_settings').select('*').eq('user_id', userId).maybeSingle();
      if (settings?.error) throw settings.error;
      const remoteRevision = remote.data?.revision || 0;
      let state: unknown = null;
      if (remoteRevision && remoteRevision !== known.revision) {
        const full = await client.from('health_records').select('state,revision').eq('user_id', userId).maybeSingle();
        if (full.error) throw full.error;
        if (full.data && full.data.revision === remoteRevision) state = full.data.state;
      }
      if (!active || account.current !== userId || choice.current !== known) return;
      const local = fingerprint(latest.current);
      if (settings) applySettings(settings.data);
      revision.current = remoteRevision; setRemoteDate(remote.data?.updated_at || ''); setRemoteReady(true); setWaiting(false);
      const decision = resumeDecision(known, remoteRevision, state, local);
      if (decision === 'changed') { setSyncStatus(remoteRevision ? 'Có thay đổi từ thiết bị khác nên đồng bộ đang tạm dừng. Tải hồ sơ từ tài khoản để tiếp tục.' : 'Bản sao trong tài khoản không còn. Bật lại đồng bộ nếu bạn muốn lưu hồ sơ này lên tài khoản.'); return; }
      const saved = decision === 'resume' ? known.saved : fingerprint(state);
      remember(userId, { revision: remoteRevision, saved });
      if (saved === local) { lastSaved.current = JSON.stringify(latest.current); setSyncStatus('Đã đồng bộ với tài khoản.'); }
      syncAllowed.current = true; setSync(true);
    })().catch(() => { if (active) setSyncStatus(RESUME_LATER); });
    return () => { active = false; };
  }, [waiting, attempt, session?.user.id, isDemo, blocked]);
  useEffect(() => {
    syncAllowed.current = sync && !isDemo;
    if (!sync || !session || !cloud || isDemo) return;
    const json = JSON.stringify(data), userId = session.user.id;
    if (json === lastSaved.current) return;
    setSyncStatus('Có thay đổi đang chờ đồng bộ…');
    const timer = setTimeout(() => {
      serial.current = serial.current.then(async () => {
        if (account.current !== userId || !cloud || !syncAllowed.current) return;
        const saved = fingerprint(data);
        // Noted before sending, so a reply lost when the app closes is not mistaken for another device.
        remember(userId, { revision: revision.current, saved: choice.current?.saved ?? '', pending: saved });
        const { data: nextRevision, error } = await cloud.rpc('save_health_record', { p_state: data, p_expected_revision: revision.current });
        if (account.current !== userId) return;
        if (error) {
          const conflict = error.message.includes('revision_conflict'), wanted = syncAllowed.current;
          syncAllowed.current = false; setSync(false); setWaiting(!conflict && wanted);
          setSyncStatus(conflict ? 'Có thay đổi từ thiết bị khác. Tải hồ sơ từ tài khoản trước khi đồng bộ tiếp.' : 'Đồng bộ chưa thành công; dữ liệu vẫn ở thiết bị và sẽ được thử lại.'); return;
        }
        revision.current = Number(nextRevision); lastSaved.current = json;
        // Turning sync off while a save was on its way must stay off.
        if (choice.current) remember(userId, { revision: revision.current, saved });
        setRemoteDate(new Date().toISOString()); setSyncStatus('Đã đồng bộ với tài khoản.');
      }).catch(() => { const wanted = syncAllowed.current; syncAllowed.current = false; setSync(false); setWaiting(wanted); setSyncStatus('Mất kết nối. Dữ liệu vẫn ở thiết bị; đồng bộ sẽ tự tiếp tục khi có mạng.'); });
    }, 800);
    return () => clearTimeout(timer);
  }, [data, sync, session?.user.id, isDemo]);

  async function restoreCloud() {
    if (!cloud || !session) return;
    setBusy(true);
    try {
      syncAllowed.current = false; setSync(false); await serial.current;
      const result = await cloud.from('health_records').select('state,revision,updated_at').eq('user_id', session.user.id).maybeSingle();
      if (result.error) throw result.error;
      if (!result.data || !isAppData(result.data.state)) { notify('Chưa có bản sao hợp lệ trong tài khoản.'); return; }
      if (!confirm('Thay hồ sơ trên thiết bị bằng dữ liệu từ tài khoản? Hãy tải bản sao hiện tại trước nếu cần.')) return;
      restore(result.data.state); revision.current = result.data.revision; lastSaved.current = JSON.stringify(result.data.state); setRemoteDate(result.data.updated_at);
      // Both copies now match, so a remembered sync can continue.
      if (choice.current && !blocked) { remember(session.user.id, { revision: result.data.revision, saved: fingerprint(result.data.state) }); setWaiting(false); syncAllowed.current = true; setSync(true); setSyncStatus('Đã đồng bộ với tài khoản.'); }
      notify('Đã tải hồ sơ từ tài khoản.');
    } catch { notify('Chưa tải được hồ sơ. Vui lòng thử lại.'); }
    finally { setBusy(false); }
  }
  async function enablePush() {
    if (!cloud || !session) return;
    if (!sync || lastSaved.current !== JSON.stringify(data)) { notify('Bật đồng bộ và chờ lưu xong hồ sơ trước khi bật nhắc nền.'); return; }
    if (!vapidPublicKey || !('PushManager' in window) || !('serviceWorker' in navigator) || !('Notification' in window)) { notify('Nhắc nền chưa sẵn sàng trên bản này hoặc trình duyệt này. Trên iPhone hãy cài lên màn hình chính.'); return; }
    if (data.profile.timezone !== Intl.DateTimeFormat().resolvedOptions().timeZone) { notify('Múi giờ đã thay đổi. Rà soát giờ thuốc và lưu lại Hồ sơ trước khi bật nhắc.'); return; }
    setBusy(true);
    try {
      if (await Notification.requestPermission() !== 'granted') { notify('Bạn chưa cấp quyền thông báo.'); return; }
      const reg = await readyServiceWorker();
      const desiredKey = applicationServerKey(vapidPublicKey);
      let sub = await reg.pushManager.getSubscription();
      if (sub && !pushKeyMatches(sub.options.applicationServerKey, desiredKey)) {
        const oldEndpoint = sub.endpoint;
        await sub.unsubscribe();
        const { error } = await cloud.from('health_push_subscriptions').delete().eq('user_id', session.user.id).eq('endpoint', oldEndpoint);
        if (error) throw error;
        sub = null;
      }
      sub ||= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: desiredKey });
      const serialized = sub.toJSON();
      const { error } = await cloud.from('health_push_subscriptions').upsert({ user_id: session.user.id, endpoint: sub.endpoint, p256dh: serialized.keys?.p256dh, auth: serialized.keys?.auth }, { onConflict: 'user_id,endpoint' });
      if (error) throw error;
      const { error: settingsError } = await cloud.from('health_notification_settings').upsert({ user_id: session.user.id, enabled: true, digest_time: dailyTime, medication_enabled: choices.medication, daily_enabled: choices.daily, environment_enabled: choices.environment, weekly_enabled: choices.weekly, monthly_enabled: choices.monthly, yearly_enabled: choices.yearly, consent_at: new Date().toISOString() });
      if (settingsError) throw settingsError;
      setPushOn(true); setDeviceReady(true); notify('Đã đăng ký nhắc nền trên thiết bị này. Hãy gửi thông báo thử để kiểm tra.');
    } catch { notify('Chưa bật được nhắc nền. Kiểm tra kết nối và cấu hình dịch vụ.'); }
    finally { setBusy(false); }
  }
  async function signIn(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!cloud) return;
    setBusy(true);
    try {
      const { error } = await cloud.auth.signInWithOtp({ email: email.trim(), options: { emailRedirectTo: new URL(import.meta.env.BASE_URL, window.location.origin).href, shouldCreateUser: true } });
      notify(error ? loginErrorMessage(error.code) : 'Đã gửi email đăng nhập. Mở liên kết trên cùng trình duyệt hoặc nhập mã được cấp ngay trong app.');
    } catch { notify(loginErrorMessage()); }
    finally { setBusy(false); }
  }
  async function verifyCode(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!cloud) return;
    if (!email.trim() || !/^[0-9]{8}$/.test(otp)) { notify('Nhập email đã nhận mã và mã đăng nhập 8 chữ số.'); return; }
    setBusy(true);
    try {
      const { error } = await cloud.auth.verifyOtp({ email: email.trim(), token: otp, type: 'email' });
      if (error) notify('Mã đăng nhập không hợp lệ hoặc đã hết hạn. Kiểm tra lại email và mã mới nhất.');
      else { setOtp(''); notify('Đã đăng nhập. Bạn có thể bật đồng bộ với tài khoản.'); }
    } catch { notify('Chưa xác minh được mã. Kiểm tra kết nối rồi thử lại.'); }
    finally { setBusy(false); }
  }
  async function sendTest() {
    if (!cloud || !session || !deviceReady) return;
    setBusy(true);
    try {
      const reg = await readyServiceWorker();
      const sub = await reg.pushManager.getSubscription();
      if (!sub) { setDeviceReady(false); notify(pushTestErrorMessage('subscription_not_found')); return; }
      const result = await cloud.functions.invoke('push-test', { body: { endpoint: sub.endpoint } });
      if (result.error) {
        let code: string | undefined;
        if (result.error.context instanceof Response) { try { code = (await result.error.context.clone().json()).error; } catch { /* Generic transport error. */ } }
        if (code === 'subscription_expired' || code === 'subscription_not_found') { setDeviceReady(false); await sub.unsubscribe(); }
        notify(pushTestErrorMessage(code));
      } else notify(result.data?.accepted ? 'Dịch vụ đã nhận yêu cầu gửi thử. Kiểm tra thông báo trên thiết bị.' : pushTestErrorMessage(result.data?.error));
    } catch { notify(pushTestErrorMessage()); }
    finally { setBusy(false); }
  }
  const content = <section className="card cloud-panel"><div className="card-heading"><h2><Cloud size={18} />Tài khoản & sao lưu</h2>{session && <ShieldCheck size={18} />}</div>
    {!cloud ? <><p className="muted">Sao lưu đa thiết bị và nhắc khi đóng app chưa được bật cho bản chạy thử này.</p><p className="source">Bạn vẫn dùng được nhật ký và tải bản sao trên thiết bị. Chưa có hồ sơ sức khỏe nào được gửi lên tài khoản.</p></>
    : isDemo ? <p className="muted">Về hồ sơ thật để đăng nhập và đồng bộ. Dữ liệu mẫu không được gửi lên tài khoản.</p>
    : !session ? <div className="form-stack"><form className="form-stack" onSubmit={signIn}><p className="muted">Đăng nhập để chủ động sao lưu và đồng bộ giữa các thiết bị. Dữ liệu chỉ được gửi khi bạn bật đồng bộ.</p><label className="field"><span>Email của bạn</span><input type="email" required value={email} onChange={e => { setEmail(e.target.value); setOtp(''); }} placeholder="ban@example.com" /></label><button className="btn outlined full-width" disabled={busy}><Mail size={16} />Gửi email đăng nhập</button></form><details><summary>Đăng nhập bằng mã trong email</summary><form className="form-stack" onSubmit={verifyCode}><label className="field"><span>Mã đăng nhập trong email</span><input inputMode="numeric" autoComplete="one-time-code" required pattern="[0-9]{8}" minLength={8} maxLength={8} value={otp} onChange={e => setOtp(e.target.value.replace(/\D/g, '').slice(0, 8))} placeholder="8 chữ số" /></label><button className="btn primary full-width" disabled={busy || !email.trim() || otp.length !== 8}>Xác nhận mã và đăng nhập</button><p className="source">Nhập mã ngay trong app đã cài; mã có hiệu lực 30 phút. Chỉ dùng mã mới nhất trong email. Nếu email chỉ có liên kết, hãy mở liên kết trên cùng trình duyệt đã yêu cầu.</p></form></details></div>
    : <div className="form-stack"><p className="muted">{session.user.email}</p>{loading ? <p className="source">Đang kết nối tài khoản…</p> : <><label className="checkbox-field"><input type="checkbox" checked={sync || waiting} disabled={(!remoteReady && !waiting) || busy} onChange={e => { if (!e.target.checked) { forget(); setSyncStatus('Đã tắt đồng bộ trên thiết bị này.'); return; } if ( revision.current && !confirm('Đồng bộ sẽ cập nhật hồ sơ trong tài khoản bằng dữ liệu trên thiết bị này. Tải bản từ tài khoản trước nếu đó là bản mới hơn.')) return; remember(session.user.id, { revision: revision.current, saved: '' }); syncAllowed.current = true; setSync(true); }} /><span>Đồng bộ khi app đang mở<small>Thiết bị này sẽ nhớ lựa chọn cho các lần mở sau. Thay đổi lịch thuốc cũng được cập nhật để gửi nhắc nền.</small></span></label>{syncStatus && <p className="source" role="status">{syncStatus}</p>}{remoteDate && <p className="source">Bản sao tài khoản: {new Date(remoteDate).toLocaleString('vi-VN')}.</p>}<button className="btn outlined full-width" onClick={restoreCloud} disabled={busy}><Download size={16} />Tải hồ sơ từ tài khoản</button><div className="form-divider" /><h3>Nhắc khi đóng app</h3><div className="notification-choices">{(Object.keys(choices) as (keyof typeof choices)[]).map((key, i) => <label className="checkbox-field" key={key}><input type="checkbox" checked={choices[key]} onChange={e => setChoices(c => ({ ...c, [key]: e.target.checked }))} /><span>{['Theo lịch thuốc và khi thuốc sắp hết', 'Bản tin hằng ngày và lịch tái khám', 'Thời tiết mỗi ngày: giữ ấm, khẩu trang, mang ô…', 'Tổng kết tuần (thứ Hai)', 'Tổng kết tháng (ngày 1)', 'Tổng kết năm (01/01)'][i]}</span></label>)}</div><label className="field"><span>Giờ bản tin, thời tiết và tổng kết</span><input type="time" value={dailyTime} required onChange={e => setDailyTime(e.target.value)} /></label><button className="btn primary full-width" disabled={busy || !sync || !vapidPublicKey} onClick={enablePush}><Bell size={17} />{pushOn ? 'Cập nhật nhắc nền' : 'Bật nhắc nền'}</button>{pushOn && <button className="btn outlined full-width" disabled={busy || !deviceReady} onClick={sendTest}><Bell size={17} />Gửi thông báo thử</button>}{pushOn && !deviceReady && <p className="source">Nhắc nền đã bật trong tài khoản. Bấm cập nhật nhắc nền để đăng ký thiết bị này và gửi thử.</p>}{pushOn && <button className="text-btn" onClick={async () => { const { error } = await cloud!.from('health_notification_settings').update({ enabled: false }).eq('user_id', session.user.id); if (!error) { setPushOn(false); setDeviceReady(false); notify('Đã tắt nhắc nền trên tài khoản.'); } else notify('Chưa tắt được, hãy thử lại.'); }}>Tắt nhắc nền trên mọi thiết bị</button>}{choices.environment && <p className="source">{!data.location ? 'Chưa chọn khu vực thời tiết nên chưa có nhắc thời tiết. Hãy chọn thành phố ở mục Khu vực thời tiết.' : data.location.name === SHARED_LOCATION ? 'Vị trí đã chia sẻ chỉ dùng để nhắc thời tiết trong 48 giờ. Chọn thành phố để được nhắc mỗi ngày.' : `Nhắc theo thời tiết ${data.location.name}, chỉ gửi khi có điều cần lưu ý. Từ 18:00 sẽ nhắc cho ngày mai.`}</p>}<p className="source">Thuốc sắp hết: nhắc khi còn khoảng 7, 3 và 1 ngày, tính theo lịch uống từ lần đếm gần nhất đã đồng bộ. Tái khám: nhắc trước 7 ngày, trước 1 ngày và trong ngày hẹn. Sau khi mua thuốc hoặc đổi ngày hẹn, hãy bật đồng bộ để cập nhật.</p><p className="source">Lời nhắc nền dùng hồ sơ đã đồng bộ gần nhất. Nhận thông báo còn phụ thuộc mạng và cài đặt thiết bị; đặt thêm báo thức cho giờ thuốc quan trọng.</p></>}<button className="text-btn" onClick={async () => { forget(); await serial.current; await cloud!.auth.signOut(); notify('Đã đăng xuất. Hồ sơ trên thiết bị vẫn được giữ.'); }}><LogOut size={16} />Đăng xuất</button><button className="text-btn danger" disabled={busy} onClick={async () => { if (!confirm('Xóa hồ sơ và đăng ký nhắc nền khỏi tài khoản? Bản trên thiết bị vẫn được giữ.')) return; forget(); setBusy(true); await serial.current; const { error } = await cloud!.rpc('delete_my_health_data'); setBusy(false); if (error) { notify('Chưa xóa được dữ liệu tài khoản, hãy thử lại.'); return; } revision.current = 0; lastSaved.current = ''; setRemoteDate(''); setPushOn(false); void movementSync.refresh(); setSyncStatus('Đã xóa dữ liệu trong tài khoản.'); notify('Đã xóa hồ sơ và nhắc nền trong tài khoản.'); }}>Xóa dữ liệu khỏi tài khoản</button></div>}
  </section>;
  return <>{container && createPortal(content, container)}
    {autoMovement && <Modal title="Cập nhật vận động tự động" close={closeAutoMovement}><MovementSync key={isDemo ? 'demo' : session?.user.id} session={session} isDemo={isDemo} sync={movementSync} notify={notify} openAccount={openAccount} /></Modal>}
  </>;
}
