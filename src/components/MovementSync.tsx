import { useCallback, useEffect, useRef, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { Copy, RefreshCw } from 'lucide-react';
import { cloud } from '../lib/cloud';
import { cloudKey, cloudUrl } from '../lib/cloudConfig';
import { remoteMovement, type MovementHistory, type MovementRow, type MovementSource } from '../lib/movement';

interface LinkState { status: 'loading' | 'off' | 'on' | 'error'; receivedAt?: string }

const refreshInterval = 5 * 60_000;

export function useMovementSync(session: Session | null, isDemo: boolean, merge: (history: MovementHistory) => void) {
  const [link, setLink] = useState<LinkState>({ status: 'loading' });
  const latest = useRef(merge); latest.current = merge;
  const userId = isDemo ? undefined : session?.user.id;
  const current = useRef(userId); current.current = userId;
  const request = useRef<AbortController | null>(null);
  const snapshot = useRef<{ owner: string; receivedAt: string; history: MovementHistory } | null>(null);

  const refresh = useCallback(async () => {
    if (!cloud || !userId || current.current !== userId) return;
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    const active = () => !controller.signal.aborted && current.current === userId;
    try {
      const found = await cloud.from('health_movement_links').select('last_received_at').eq('user_id', userId)
        .abortSignal(controller.signal).maybeSingle();
      if (!active()) return;
      if (found.error) throw found.error;
      const receivedAt = found.data?.last_received_at;
      if (!receivedAt) {
        snapshot.current = null;
        setLink({ status: found.data ? 'on' : 'off' });
        return;
      }
      if (snapshot.current?.owner !== userId || snapshot.current.receivedAt !== receivedAt) {
        const rows: MovementRow[] = [];
        const pageSize = 500;
        for (let offset = 0; ; offset += pageSize) {
          const days = await cloud.from('health_movement_days').select('day,source,steps,distance_km').eq('user_id', userId)
            .order('day', { ascending: false }).order('source').range(offset, offset + pageSize - 1).abortSignal(controller.signal);
          if (!active()) return;
          if (days.error) throw days.error;
          rows.push(...days.data as MovementRow[]);
          if (days.data.length < pageSize) break;
        }
        snapshot.current = { owner: userId, receivedAt, history: remoteMovement(rows) };
      }
      latest.current(snapshot.current.history);
      setLink({ status: 'on', receivedAt });
    } catch { if (active()) setLink({ status: 'error' }); }
    finally { if (request.current === controller) request.current = null; }
  }, [userId]);
  useEffect(() => {
    setLink({ status: 'loading' });
    if (!userId || !cloud) return;
    const visible = () => {
      if (document.visibilityState === 'visible' && navigator.onLine && !request.current) void refresh();
    };
    if (navigator.onLine) void refresh();
    else setLink({ status: 'error' });
    const timer = window.setInterval(visible, refreshInterval);
    document.addEventListener('visibilitychange', visible);
    window.addEventListener('online', visible);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', visible);
      window.removeEventListener('online', visible);
      request.current?.abort();
      request.current = null;
      snapshot.current = null;
    };
  }, [refresh, userId]);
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
    <p>Cài một lần trên iPhone. Sau đó Phím tắt tự gửi bước chân và quãng đường của 7 ngày gần nhất. App tự lấy về khi mở, khi có mạng trở lại và mỗi 5 phút khi đang xem.</p>
    <p className="muted">Số liệu được lưu trong tài khoản của bạn, kể cả khi chưa bật đồng bộ hồ sơ.</p>
    {link.status === 'error' && <p className="form-error" role="alert">Chưa kết nối được dịch vụ cập nhật tự động. Hãy thử lại sau.</p>}
    {link.status === 'on' && <p role="status"><strong>{link.receivedAt ? 'Nhận gần nhất: ' + new Date(link.receivedAt).toLocaleString('vi-VN') : 'Đã có mã, chưa nhận số liệu nào.'}</strong></p>}
    {link.receivedAt && Date.now() - Date.parse(link.receivedAt) > 48 * 60 * 60_000 &&
      <p className="muted">Đã hơn hai ngày kể từ lần nhận gần nhất. Kiểm tra lịch trong Phím tắt và lần đồng bộ của Garmin Connect nếu bạn dùng đồng hồ.</p>}
    <div className="button-row">
      <button className={'btn ' + (link.status === 'on' ? 'outlined' : 'primary')} disabled={busy || link.status === 'loading' || link.status === 'error'} onClick={create}>{link.status === 'on' ? 'Tạo mã mới' : 'Tạo mã kết nối'}</button>
      {link.status !== 'off' && <button className="btn outlined" disabled={busy} onClick={() => void refresh()}><RefreshCw size={16} />Kiểm tra lại</button>}
    </div>
    {(token || link.status === 'on') && <>
      {token && <p className="muted">Mã chỉ hiện lần này. Ai có mã đều gửi được số liệu vào hồ sơ của bạn, nên đừng chia sẻ Phím tắt có chứa mã.</p>}
      <details key={token ? 'new' : 'linked'} open={!!token}><summary>Cấu hình Phím tắt cho Garmin và iPhone</summary>
      <div className="form-stack">
      <label className="field"><span>Nguồn số liệu</span><select value={source} onChange={e => setSource(e.target.value as MovementSource)}><option value="Garmin">Đồng hồ Garmin</option><option value="iPhone">iPhone</option></select></label>
      <div><h3>Nội dung cần dán</h3>
        <CopyRow name="URL" value={cloudUrl + '/rest/v1/rpc/receive_movement'} notify={notify} />
        <CopyRow name="apikey" value={cloudKey!} notify={notify} />
        {token ? <CopyRow name="p_token" value={token} notify={notify} /> : <p className="muted">Dùng mã p_token đã lưu trong Phím tắt trên iPhone.</p>}
        <CopyRow name="p_source" value={source} notify={notify} />
      </div>
      <h3>Tạo Phím tắt</h3>
      <p className="muted">Nếu dùng cả Garmin và iPhone, hãy tạo Phím tắt cho một nguồn rồi nhân bản cho nguồn còn lại. Giữ cùng mã kết nối, đổi cả hai bộ lọc Source và trường p_source. App ưu tiên Garmin theo từng chỉ số trong ngày.</p>
      <ol className="health-steps">
        {source === 'Garmin' && <li>Trong Sức khỏe → ảnh hồ sơ → Ứng dụng và dịch vụ → Connect, cho phép ghi bước chân và quãng đường. Mở Garmin Connect đến khi đồng hồ đồng bộ xong để dữ liệu xuất hiện trong Sức khỏe.</li>}
        <li>Mở app <strong>Phím tắt</strong> → dấu + → thêm thao tác <strong>Find Health Samples</strong>. Chọn loại <strong>Steps</strong>, Start Date trong <strong>7 ngày gần nhất</strong>, thêm bộ lọc <strong>Source</strong> là <strong>{source === 'Garmin' ? 'Connect' : 'iPhone của bạn'}</strong>, Group By <strong>Day</strong>. Cho phép đọc dữ liệu Sức khỏe khi được hỏi.</li>
        <li>Thêm thao tác này lần nữa với loại <strong>Walking + Running Distance</strong>, đơn vị <strong>km</strong>, cùng bộ lọc.</li>
        <li>Thêm <strong>Get Contents of URL</strong>, dán URL ở trên. Chọn Method <strong>POST</strong>, thêm Header tên <strong>apikey</strong> với giá trị đã sao chép, Request Body là <strong>JSON</strong>.</li>
        <li>Thêm 6 trường loại <strong>Text</strong>:
          <ul>
            <li><strong>p_token</strong> và <strong>p_source</strong>: dán từ trên.</li>
            <li><strong>p_step_dates</strong>: kết quả Steps, đổi thành <strong>Start Date</strong>, định dạng ngày Custom <strong>yyyy-MM-dd</strong>.</li>
            <li><strong>p_steps</strong>: kết quả Steps, đổi thành <strong>Value</strong>.</li>
            <li><strong>p_distance_dates</strong> và <strong>p_distances</strong>: làm tương tự với kết quả quãng đường.</li>
          </ul></li>
        <li>Chạy thử. Kết quả hiện <strong>saved</strong> kèm một số lớn hơn 0 là đã gửi được. Khi quay lại app, bạn sẽ thấy thời điểm nhận gần nhất.</li>
      </ol>
      </div></details>
      <h3>Đặt lịch gửi hằng ngày trên iPhone</h3>
      <ol className="health-steps">
        <li>Trong <strong>Phím tắt → Tự động hóa → Thời gian trong ngày</strong>, chọn giờ thường dùng điện thoại, chọn <strong>Hằng ngày → Chạy ngay</strong>.</li>
        <li>Thêm tác vụ <strong>Chạy phím tắt</strong> và chọn Phím tắt vừa tạo. Nếu có hai nguồn, thêm một tác vụ cho từng Phím tắt rồi lưu.</li>
        <li>Nếu iPhone đang khóa, Phím tắt có thể chưa đọc được Sức khỏe. Để gửi bù, thêm tự động hóa <strong>Ứng dụng → Garmin Connect</strong> (hoặc app thường dùng) <strong>→ Được đóng → Chạy ngay</strong> với cùng các tác vụ.</li>
      </ol>
      <p className="muted">Mỗi lần chạy sẽ gửi bù tối đa 7 ngày. Thời lượng buổi đi bộ vẫn lấy từ tệp Apple Health.</p>
    </>}
    {link.status === 'on' && <button className="text-btn danger" disabled={busy} onClick={remove}>Tắt cập nhật tự động</button>}
  </div>;
}
