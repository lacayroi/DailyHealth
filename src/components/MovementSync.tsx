import { useCallback, useEffect, useRef, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { Copy, RefreshCw } from 'lucide-react';
import { cloud } from '../lib/cloud';
import { cloudKey, cloudUrl } from '../lib/cloudConfig';
import { remoteMovement, type MovementHistory, type MovementRow, type MovementSource } from '../lib/movement';

interface LinkState { status: 'loading' | 'off' | 'on' | 'error'; receivedAt?: string }

/** Fetches what the Shortcut sent when the app opens, returns to the foreground or reconnects. */
export function useMovementSync(session: Session | null, isDemo: boolean, merge: (history: MovementHistory) => void) {
  const [link, setLink] = useState<LinkState>({ status: 'loading' });
  const latest = useRef(merge); latest.current = merge;
  const userId = isDemo ? undefined : session?.user.id;
  const current = useRef(userId); current.current = userId;
  const refresh = useCallback(async () => {
    if (!cloud || !userId) return;
    try {
      const found = await cloud.from('health_movement_links').select('last_received_at').eq('user_id', userId).maybeSingle();
      if (current.current !== userId) return;
      if (found.error) throw found.error;
      if (!found.data) { setLink({ status: 'off' }); return; }
      setLink({ status: 'on', receivedAt: found.data.last_received_at ?? undefined });
      if (!found.data.last_received_at) return;
      const days = await cloud.from('health_movement_days').select('day,source,steps,distance_km').eq('user_id', userId).order('day', { ascending: false }).limit(800);
      if (current.current !== userId) return;
      if (days.error) throw days.error;
      latest.current(remoteMovement(days.data as MovementRow[]));
    } catch { if (current.current === userId) setLink({ status: 'error' }); }
  }, [userId]);
  useEffect(() => {
    setLink({ status: 'loading' });
    const visible = () => { if (document.visibilityState === 'visible') void refresh(); };
    void refresh();
    document.addEventListener('visibilitychange', visible); window.addEventListener('online', visible);
    return () => { document.removeEventListener('visibilitychange', visible); window.removeEventListener('online', visible); };
  }, [refresh]);
  return { link, refresh };
}

function CopyRow({ name, value, notify }: { name: string; value: string; notify: (s: string) => void }) {
  return <div className="copy-row"><div><strong>{name}</strong><code>{value}</code></div>
    <button className="icon-btn" aria-label={'Sao chép ' + name} onClick={async () => {
      try { await navigator.clipboard.writeText(value); notify('Đã sao chép ' + name + '.'); } catch { notify('Chưa sao chép được. Hãy nhấn giữ để chọn nội dung.'); }
    }}><Copy size={17} /></button></div>;
}

export function MovementSync({ session, isDemo, sync: { link, refresh }, notify, openAccount }: {
  session: Session | null; isDemo: boolean; sync: ReturnType<typeof useMovementSync>; notify: (s: string) => void; openAccount: () => void;
}) {
  const [token, setToken] = useState('');
  const [source, setSource] = useState<MovementSource>('Garmin');
  const [busy, setBusy] = useState(false);
  if (!cloud) return <p className="muted">Bản này chưa cấu hình tài khoản nên chưa dùng được cập nhật tự động.</p>;
  if (isDemo) return <p className="muted">Về hồ sơ thật để thiết lập cập nhật tự động.</p>;
  if (!session) return <div className="form-stack"><p>Phím tắt trên iPhone gửi số liệu vào tài khoản của bạn, nên cần đăng nhập một lần.</p><button className="btn primary" onClick={openAccount}>Đến phần đăng nhập</button></div>;
  async function create() {
    if (link.status === 'on' && !confirm('Tạo mã mới sẽ làm mã trong Phím tắt hiện tại ngừng hoạt động. Tiếp tục?')) return;
    setBusy(true);
    try {
      const { data, error } = await cloud!.rpc('create_movement_link');
      if (error || typeof data !== 'string') throw error;
      setToken(data); await refresh();
    } catch { notify('Chưa tạo được mã. Kiểm tra kết nối rồi thử lại.'); }
    finally { setBusy(false); }
  }
  async function remove() {
    if (!confirm('Tắt cập nhật tự động và xóa số liệu Phím tắt đã gửi khỏi tài khoản? Số liệu trong hồ sơ trên thiết bị vẫn được giữ.')) return;
    setBusy(true);
    try {
      const { error } = await cloud!.rpc('remove_movement_link');
      if (error) throw error;
      setToken(''); await refresh(); notify('Đã tắt cập nhật tự động.');
    } catch { notify('Chưa tắt được, hãy thử lại.'); }
    finally { setBusy(false); }
  }
  return <div className="form-stack">
    <p>Cài một lần trên iPhone. Sau đó Phím tắt tự gửi bước chân và quãng đường của 7 ngày gần nhất; app tự lấy về mỗi khi mở.</p>
    <p className="muted">Số liệu được lưu trong tài khoản của bạn, kể cả khi chưa bật đồng bộ hồ sơ.</p>
    {link.status === 'error' && <p className="form-error" role="alert">Chưa kết nối được dịch vụ cập nhật tự động. Hãy thử lại sau.</p>}
    {link.status === 'on' && <p role="status"><strong>{link.receivedAt ? 'Nhận gần nhất: ' + new Date(link.receivedAt).toLocaleString('vi-VN') : 'Đã có mã, chưa nhận số liệu nào.'}</strong></p>}
    <div className="button-row">
      <button className={'btn ' + (link.status === 'on' ? 'outlined' : 'primary')} disabled={busy || link.status === 'loading'} onClick={create}>{link.status === 'on' ? 'Tạo mã mới' : 'Tạo mã kết nối'}</button>
      {link.status !== 'off' && <button className="btn outlined" disabled={busy} onClick={() => void refresh()}><RefreshCw size={16} />Kiểm tra lại</button>}
    </div>
    {token && <>
      <p className="muted">Mã chỉ hiện lần này. Ai có mã đều gửi được số liệu vào hồ sơ của bạn, nên đừng chia sẻ Phím tắt có chứa mã.</p>
      <label className="field"><span>Nguồn số liệu</span><select value={source} onChange={e => setSource(e.target.value as MovementSource)}><option value="Garmin">Đồng hồ Garmin</option><option value="iPhone">iPhone</option></select></label>
      <div><h3>Nội dung cần dán</h3>
        <CopyRow name="URL" value={cloudUrl + '/rest/v1/rpc/receive_movement'} notify={notify} />
        <CopyRow name="apikey" value={cloudKey!} notify={notify} />
        <CopyRow name="p_token" value={token} notify={notify} />
        <CopyRow name="p_source" value={source} notify={notify} />
      </div>
      <h3>Tạo Phím tắt</h3>
      <p className="muted">Tên thao tác ghi theo tiếng Anh; máy tiếng Việt có thể hiện tên khác.</p>
      <ol className="health-steps">
        {source === 'Garmin' && <li>Trong Sức khỏe → ảnh hồ sơ → Ứng dụng và dịch vụ → Connect, cho phép ghi bước chân và quãng đường.</li>}
        <li>Mở app <strong>Phím tắt</strong> → dấu + → thêm thao tác <strong>Find Health Samples</strong>. Chọn loại <strong>Steps</strong>, Start Date trong <strong>7 ngày gần nhất</strong>, thêm bộ lọc <strong>Source</strong> là <strong>{source === 'Garmin' ? 'Connect' : 'iPhone của bạn'}</strong>, Group By <strong>Day</strong>. Cho phép đọc dữ liệu Sức khỏe khi được hỏi.</li>
        <li>Thêm thao tác này lần nữa với loại <strong>Walking + Running Distance</strong>, đơn vị <strong>km</strong>, cùng bộ lọc.</li>
        <li>Thêm <strong>Get Contents of URL</strong>, dán URL ở trên. Chọn Method <strong>POST</strong>, thêm Header tên <strong>apikey</strong>, Request Body là <strong>JSON</strong>.</li>
        <li>Thêm 6 trường loại <strong>Text</strong>:
          <ul>
            <li><strong>p_token</strong> và <strong>p_source</strong>: dán từ trên.</li>
            <li><strong>p_step_dates</strong>: kết quả Steps, đổi thành <strong>Start Date</strong>, định dạng ngày Custom <strong>yyyy-MM-dd</strong>.</li>
            <li><strong>p_steps</strong>: kết quả Steps, đổi thành <strong>Value</strong>.</li>
            <li><strong>p_distance_dates</strong> và <strong>p_distances</strong>: làm tương tự với kết quả quãng đường.</li>
          </ul></li>
        <li>Chạy thử. Kết quả hiện <strong>saved</strong> kèm một số lớn hơn 0 là đã gửi được. Quay lại đây và chạm Kiểm tra lại.</li>
        <li>Sang tab <strong>Tự động hóa</strong> → Ứng dụng → chọn một app bạn mở hằng ngày{source === 'Garmin' ? ' (ví dụ Garmin Connect)' : ''} → Được đóng → <strong>Chạy ngay</strong> → chọn Phím tắt vừa tạo.</li>
      </ol>
      <p className="muted">Nên dùng kiểu Ứng dụng thay vì hẹn giờ: iPhone khóa dữ liệu Sức khỏe khi màn hình khóa. Ngày bị lỡ sẽ được gửi bù trong lần chạy sau, tối đa 7 ngày. Thời lượng buổi đi bộ vẫn cần nhập từ tệp.</p>
    </>}
    {link.status === 'on' && <button className="text-btn danger" disabled={busy} onClick={remove}>Tắt cập nhật tự động</button>}
  </div>;
}
