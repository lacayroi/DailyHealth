# Thiết lập dịch vụ tài khoản và nhắc nền

Project **DailyHealth** (`elxxihainhbpamvieahc`), Singapore `ap-southeast-1`, thuộc tổ chức DailyHealth mới trên gói miễn phí. [Dashboard](https://supabase.com/dashboard/project/elxxihainhbpamvieahc) · [App](https://lacayroi.github.io/DailyHealth/).

Đã triển khai schema/RLS, Auth email PKCE/OTP, Gmail SMTP và mẫu email 8 chữ số, VAPID, `daily-digest`, `push-test`, Vault và lịch Cron mỗi phút. Đã kiểm tra trực tiếp Auth, phân quyền hai tài khoản, revision, endpoint push và các lượt Cron HTTP 200. Chưa kiểm chứng việc hiển thị thông báo trên điện thoại thật; thực hiện theo `TESTING.md`.

## Cấu hình email đã áp dụng

Đã áp dụng Gmail SMTP ngày **15/12/2026**, host `smtp.gmail.com`, port `587` (STARTTLS), tên gửi DailyHealth. Auth giới hạn 30 email/giờ; cả mẫu xác nhận tài khoản mới và đăng nhập đều có OTP 8 chữ số, hết hạn sau 30 phút. Xác nhận email vẫn bật.

Đã kiểm tra đăng nhập SMTP qua TLS và chạy kiểm tra Auth/OTP, RLS, revision, push authorization và Cron trên Supabase thật bằng tài khoản tạm, sau đó xóa tài khoản. Không gửi email/push trong quá trình kiểm tra. Để kiểm tra việc nhận thư, dùng **Gửi email đăng nhập** trong app.

Mật khẩu ứng dụng nằm trong `.env.smtp.local` riêng tư (0600), được loại khỏi Git; không gửi mật khẩu vào chat. Dùng script bên dưới nếu cần đổi tài khoản gửi.

Nguồn: [Supabase Auth SMTP](https://supabase.com/docs/guides/auth/auth-smtp).

### Dùng Gmail cho bản thử

Đã chuẩn bị `npm run setup:gmail` để cấu hình Gmail mà không đưa mật khẩu lên Git:

1. Bật xác minh hai bước và tạo mật khẩu ứng dụng **DailyHealth** tại [Google App Passwords](https://myaccount.google.com/apppasswords). Dùng mật khẩu ứng dụng 16 ký tự, không dùng mật khẩu đăng nhập Google. [Hướng dẫn Google](https://support.google.com/accounts/answer/185833).
2. Chạy `npm run setup:gmail -- --prepare` (giữ nguyên giá trị cũ nếu đã có). Điền trực tiếp hai dòng trong tệp riêng tư `.env.smtp.local`: `SMTP_GMAIL_ADDRESS=` và `SMTP_GMAIL_APP_PASSWORD=`. Không gửi giá trị trong chat.
3. Chạy `npm run setup:gmail -- --check` để kiểm tra định dạng, sau đó `npm run setup:gmail` để áp dụng lên Supabase. Script dùng `smtp.gmail.com:587`, sender và username cùng địa chỉ Gmail, tên gửi DailyHealth, giới hạn Auth 30 email/giờ. Sau khi SMTP được lưu, script mới áp dụng hai mẫu email chứa OTP 8 chữ số và liên kết, có hiệu lực 30 phút. Supabase miễn phí chặn đổi mẫu email khi còn dùng sender mặc định; không cần nâng gói. Nó không gửi email.
4. Yêu cầu email đăng nhập từ app để kiểm tra hộp thư. Chọn **Đăng nhập bằng mã trong email**, nhập mã 8 chữ số ngay trong app đã cài để hoàn tất đăng nhập; hoặc mở liên kết trên cùng trình duyệt đã yêu cầu. Gmail có giới hạn gửi riêng; dùng dịch vụ email giao dịch khi mở rộng.

Script chỉ thay đổi SMTP, giới hạn gửi email và cấu hình OTP/mẫu email. Nó giữ tệp cấu hình tạm ở quyền 0600 rồi xóa; stdout của CLI được giữ kín. Chạy lại cấu hình Supabase chính không xóa SMTP vì các thuộc tính không khai báo được giữ nguyên trong CLI v3. [Supabase: Google SMTP](https://supabase.com/kb/troubleshooting/using-google-smtp-with-supabase-custom-smtp-ZZzU4Y).

## Chạy lại cấu hình

Đăng nhập Supabase CLI và GitHub CLI trước. Script dùng cú pháp Supabase CLI v3. Các thao tác sau áp dụng trên project thật:

```bash
npm run setup:webpush
npm run setup:supabase -- --deploy --github
npm run check:supabase
```

`setup:webpush` giữ nguyên cặp khóa đã tạo; lưu secrets vào `.env.webpush.local` với quyền 0600. `setup:supabase` cập nhật `.env.local` bằng khóa công khai, cập nhật Vault và lịch Cron; `--deploy` áp dụng schema, Auth, Edge secrets/functions; `--github` cập nhật ba Actions variables công khai. Có thể chọn project khác qua `DAILYHEALTH_PROJECT_REF`. Script không xuất khóa ra terminal. Không xóa tệp khóa để tạo lại khi đã có thiết bị đăng ký; đổi VAPID buộc các thiết bị đăng ký lại.

`check:supabase` tạo hai tài khoản tổng hợp `@example.invalid` không gửi email, kiểm tra dịch vụ thật và xóa trong `finally`. Nó không gọi provider gửi push. Cần tài khoản CLI có quyền quản trị. Sao lưu secrets vào nơi quản lý mật khẩu tin cậy; `.env.webpush.local` và `.env.deploy.local` không nằm trong Git hoặc ZIP phát hành.

## 1. Cơ sở dữ liệu

Với Supabase CLI v3, chạy `supabase db push --remote=elxxihainhbpamvieahc --yes`, hoặc chạy lần lượt các tệp trong `migrations/` bằng SQL Editor. `202612190001_movement_sync.sql` thêm phần nhận vận động từ Phím tắt iPhone: hàm `receive_movement` gọi được bằng khóa publishable nhưng cần mã riêng của người dùng; máy chủ chỉ lưu mã băm. Bật email sign-in và đặt Site URL/Redirect URLs đúng origin + base path của PWA. Đăng nhập dùng PKCE: mở email trên cùng trình duyệt đã yêu cầu.

Các bảng đều bật RLS. Chỉ người dùng đăng nhập được đọc/sửa hồ sơ và subscription của mình. Bảng job và hàm claim chỉ server service_role sử dụng. Dùng `save_health_record` để ghi có kiểm tra revision; không tự sửa trực tiếp bảng từ các client khác. Giới hạn bản sao tài khoản 1 MB.

## 2. Khóa và môi trường

Sao chép `.env.example` thành `.env.local` ở gốc app, điền:

```text
VITE_SUPABASE_URL=https://<project>.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=<publishable hoặc anon key>
VITE_VAPID_PUBLIC_KEY=<public key>
```

Chạy `npm run setup:webpush` để tạo cặp VAPID P-256 và dùng script cấu hình để cất private key vào Supabase Edge Function secrets. Không commit kết quả, không gửi khóa bí mật vào chat, không đặt service_role hoặc private key trong biến bắt đầu bằng `VITE_`.

Các secrets cho Edge Function:

```text
VAPID_PUBLIC_KEY=<public key giống frontend>
VAPID_PRIVATE_KEY=<private key>
VAPID_SUBJECT=https://lacayroi.github.io/DailyHealth/
APP_ORIGINS=https://lacayroi.github.io
CRON_SECRET=<chuỗi ngẫu nhiên dài, riêng cho Cron>
```

`SUPABASE_URL` và `SUPABASE_SERVICE_ROLE_KEY` được runtime Supabase cung cấp. Dùng giao diện Dashboard để nhập secrets, tránh khóa trong lịch sử shell. Build lại frontend sau khi đổi biến công khai.

## 3. Triển khai hàm và Cron

```bash
npm exec --yes --package=supabase -- supabase functions deploy daily-digest push-test --remote=elxxihainhbpamvieahc --use-api --yes
```

`daily-digest` tự bắt buộc `Authorization: Bearer <CRON_SECRET>`. `push-test` xác thực JWT bằng `auth.getUser()`, kiểm tra origin, quyền nhắc và endpoint thuộc tài khoản, giới hạn một lượt được chấp nhận mỗi phút/thiết bị. Cả hai dùng `verify_jwt=false` ở gateway để hỗ trợ JWT mới; xác thực diễn ra trong hàm. Không dùng CRON_SECRET trong frontend.

Script đã bật `pg_cron`, `pg_net` và tạo job bên dưới. Nếu cấu hình thủ công, bật hai extension trong Dashboard. Cất **URL đầy đủ** `https://<project>.supabase.co/functions/v1/daily-digest` vào Vault với tên `health_dispatch_url`, cất CRON_SECRET cùng giá trị đã thiết lập ở Edge Function vào Vault với tên `health_cron_secret`. Tạo job:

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
4. Bấm **Gửi thông báo thử** và kiểm tra vùng thông báo trên điện thoại. Đặt một giờ thuốc thử sắp tới. Đóng app, kiểm tra nhận thông báo trên Android và iPhone thật. iPhone cần app trên Home Screen, iOS 16.4+.
5. Kiểm tra tắt nhắc, token hết hạn, thiếu mạng, timezone, liều đã xác nhận, hai thiết bị và xung đột revision.
6. Kiểm tra RLS bằng hai tài khoản độc lập: A không đọc/sửa state, settings hoặc push endpoint của B; anon không đọc được bất kỳ hồ sơ nào. Job/RPC claim không gọi được từ khóa publishable.

Không phát hành phần nhắc nền là “đã kiểm thử” trước khi hoàn thành bước này. Kiểm tra cục bộ lịch nhắc và Deno type-check không thay thế được kiểm tra dịch vụ thực.

## Hành vi vận hành

- Xử lý giờ theo IANA timezone đã lưu trong hồ sơ. Cửa sổ bắt kịp 6 phút; không gửi bù các giờ từ nhiều giờ trước.
- Khóa job theo user + loại + ngày/giờ để tránh gửi lặp khi Cron chạy lại; lease 2 phút, tối đa 3 lần thử. Nhà cung cấp chấp nhận push không có nghĩa thiết bị đã hiển thị. Có khả năng lặp hiếm khi provider nhận nhưng cập nhật DB thất bại.
- Xóa subscription trả 404/410, hạn chế endpoint đến các nhà cung cấp Web Push đã liệt kê. Không gửi request tới URL tùy ý từ dữ liệu người dùng.
- Thông báo khóa màn hình không chứa tên bệnh, thuốc, lịch sử cơn hoặc dữ liệu vị trí. Mở thông báo đi đến trang tương ứng.
- Tổng kết tuần thứ Hai, tháng ngày 1, năm 01/01 theo giờ đã chọn. Nội dung chi tiết nằm trong báo cáo của app; push chỉ là lời nhắc mở app.
- Nhắc hết thuốc đi cùng `medication_enabled`, nhắc tái khám đi cùng `daily_enabled`; gửi vào giờ bản tin. Hết thuốc: một lần ở mỗi mốc 7, 3, 1 ngày cho mỗi lần đếm; máy chủ coi các liều theo lịch là đã uống trừ khi đánh dấu bỏ, vì bản đồng bộ có thể thiếu xác nhận mới. Tái khám: trước 7 ngày, trước 1 ngày và trong ngày (bỏ qua nếu giờ bản tin từ 18:00). Thông báo không chứa tên thuốc; TTL 6 giờ.
- Nhắc thời tiết là lựa chọn riêng, tối đa 1 lần/ngày, gửi vào giờ bản tin đã chọn và chỉ khi có điều cần lưu ý. Trước 18:00 dùng dự báo phần còn lại của hôm nay, từ 18:00 dùng dự báo ngày mai. Thành phố đã chọn không hết hạn; vị trí GPS đã chia sẻ chỉ dùng trong 48 giờ. Payload chỉ chứa mã gợi ý; service worker đổi mã thành câu cố định trong `src/lib/pushTips.json`. Ngưỡng nằm trong `src/lib/environment.ts` (dùng chung cho app và hàm), là ngưỡng tiện ích, không phải ngưỡng y khoa/dự báo cơn. Không có dữ liệu thì không báo “an toàn”.
- Job không chứa nội dung hồ sơ và được dọn sau 35 ngày. Có thể tắt nhắc trên mọi thiết bị trong app. Quy trình xóa dữ liệu máy chủ/sao lưu cần chính sách vận hành riêng.
- Mức thử nghiệm: tối đa 1.000 tài khoản bật nhắc; hàm cần chia tải/hàng đợi và lấy thời tiết theo nhóm vị trí trước khi tăng quy mô.
