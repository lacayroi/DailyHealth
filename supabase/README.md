# Thiết lập dịch vụ tài khoản và nhắc nền

Chưa có dịch vụ nào được cấu hình hoặc khóa nào được đính kèm mã nguồn. Thực hiện trên dự án Supabase bạn quản lý, sau khi kiểm tra vị trí lưu dữ liệu và chính sách truy cập phù hợp.

## 1. Cơ sở dữ liệu

Liên kết Supabase CLI với dự án, chạy `supabase db push`, hoặc chạy migration `migrations/202612150001_health.sql` trong SQL Editor. Bật email sign-in và đặt Site URL/Redirect URLs đúng origin + base path của PWA. Đăng nhập dùng PKCE: mở email trên cùng trình duyệt đã yêu cầu.

Các bảng đều bật RLS. Chỉ người dùng đăng nhập được đọc/sửa hồ sơ và subscription của mình. Bảng job và hàm claim chỉ server service_role sử dụng. Dùng `save_health_record` để ghi có kiểm tra revision; không tự sửa trực tiếp bảng từ các client khác. Giới hạn bản sao tài khoản 1 MB.

## 2. Khóa và môi trường

Sao chép `.env.example` thành `.env.local` ở gốc app, điền:

```text
VITE_SUPABASE_URL=https://<project>.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=<publishable hoặc anon key>
VITE_VAPID_PUBLIC_KEY=<public key>
```

Tạo cặp VAPID bằng công cụ Web Push tin cậy (ví dụ `npx web-push generate-vapid-keys`) và cất private key vào Supabase Edge Function secrets. Không commit kết quả, không gửi khóa bí mật vào chat, không đặt service_role hoặc private key trong biến bắt đầu bằng `VITE_`.

Các secrets cho Edge Function:

```text
VAPID_PUBLIC_KEY=<public key giống frontend>
VAPID_PRIVATE_KEY=<private key>
VAPID_SUBJECT=mailto:<email quản trị dịch vụ>
CRON_SECRET=<chuỗi ngẫu nhiên dài, riêng cho Cron>
```

`SUPABASE_URL` và `SUPABASE_SERVICE_ROLE_KEY` được runtime Supabase cung cấp. Dùng giao diện Dashboard để nhập secrets, tránh khóa trong lịch sử shell. Build lại frontend sau khi đổi biến công khai.

## 3. Triển khai hàm và Cron

```bash
supabase functions deploy daily-digest
```

`verify_jwt=false` chỉ áp dụng cho endpoint Cron này; hàm tự bắt buộc `Authorization: Bearer <CRON_SECRET>` và từ chối yêu cầu không hợp lệ. Không dùng CRON_SECRET trong frontend.

Bật `pg_cron` và `pg_net` trong Dashboard. Cất **URL đầy đủ** `https://<project>.supabase.co/functions/v1/daily-digest` vào Vault với tên `health_dispatch_url`, cất CRON_SECRET cùng giá trị đã thiết lập ở Edge Function vào Vault với tên `health_cron_secret`. Tạo job:

```sql
select cron.schedule(
  'health-dispatch-every-minute', '* * * * *',
  $job$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name='health_dispatch_url'),
    headers := jsonb_build_object(
      'Content-Type','application/json',
      'Authorization','Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name='health_cron_secret')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  );
  $job$
);
```

Tài liệu chính thức: [Scheduling Edge Functions](https://supabase.com/docs/guides/functions/schedule-functions). Vault không loại bỏ yêu cầu quản lý quyền SQL: hạn chế người có quyền đọc decrypted secrets và hàng đợi `pg_net`.

## 4. Bật từ app và kiểm tra thực tế

1. Cài PWA, đăng nhập, nhập hồ sơ thử nghiệm không có dữ liệu y tế thật.
2. Vào Hồ sơ → Tài khoản & sao lưu. Nếu có bản trên đám mây, chọn đúng bản trước khi bật đồng bộ.
3. Bật đồng bộ, chờ báo thành công, rồi bật nhắc nền và quyền thông báo.
4. Đặt một giờ thuốc thử sắp tới. Đóng app, kiểm tra nhận thông báo trên Android và iPhone thật. iPhone cần app trên Home Screen, iOS 16.4+.
5. Kiểm tra tắt nhắc, token hết hạn, thiếu mạng, timezone, liều đã xác nhận, hai thiết bị và xung đột revision.
6. Kiểm tra RLS bằng hai tài khoản độc lập: A không đọc/sửa state, settings hoặc push endpoint của B; anon không đọc được bất kỳ hồ sơ nào. Job/RPC claim không gọi được từ khóa publishable.

Không phát hành phần nhắc nền là “đã kiểm thử” trước khi hoàn thành bước này. Kiểm tra cục bộ lịch nhắc và Deno type-check không thay thế được kiểm tra dịch vụ thực.

## Hành vi vận hành

- Xử lý giờ theo IANA timezone đã lưu trong hồ sơ. Cửa sổ bắt kịp 6 phút; không gửi bù các giờ từ nhiều giờ trước.
- Khóa job theo user + loại + ngày/giờ để tránh gửi lặp khi Cron chạy lại; lease 2 phút, tối đa 3 lần thử. Nhà cung cấp chấp nhận push không có nghĩa thiết bị đã hiển thị. Có khả năng lặp hiếm khi provider nhận nhưng cập nhật DB thất bại.
- Xóa subscription trả 404/410, hạn chế endpoint đến các nhà cung cấp Web Push đã liệt kê. Không gửi request tới URL tùy ý từ dữ liệu người dùng.
- Thông báo khóa màn hình không chứa tên bệnh, thuốc, lịch sử cơn hoặc dữ liệu vị trí. Mở thông báo đi đến trang tương ứng.
- Tổng kết tuần thứ Hai, tháng ngày 1, năm 01/01 theo giờ đã chọn. Nội dung chi tiết nằm trong báo cáo của app; push chỉ là lời nhắc mở app.
- Lưu ý môi trường là lựa chọn riêng, tối đa 1 lần/ngày, kiểm tra mỗi 30 phút và chỉ dùng vị trí cập nhật trong 48 giờ. Ngưỡng tiện ích: cảm nhận từ 35°C hoặc US AQI >100; đây không phải ngưỡng y khoa/dự báo cơn. Không có dữ liệu thì không báo “an toàn”.
- Job không chứa nội dung hồ sơ và được dọn sau 35 ngày. Có thể tắt nhắc trên mọi thiết bị trong app. Quy trình xóa dữ liệu máy chủ/sao lưu cần chính sách vận hành riêng.
- Mức thử nghiệm: tối đa 1.000 tài khoản bật nhắc; hàm cần chia tải/hàng đợi và lấy thời tiết theo nhóm vị trí trước khi tăng quy mô.
