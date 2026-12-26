# Sức Khỏe Mỗi Ngày

PWA React/TypeScript tiếng Việt dành cho ghi nhận sức khỏe, lịch thuốc theo đơn, nhật ký cơn/dấu hiệu, giấc ngủ và thời tiết. Giao diện thích ứng điện thoại/máy tính, có ngoại tuyến và hướng dẫn cài lên màn hình chính.

Bản thử nghiệm **v0.1.0-beta.3** · [Mở app](https://lacayroi.github.io/DailyHealth/) · [Các bản phát hành](https://github.com/lacayroi/DailyHealth/releases) · [Danh sách thử chức năng](./TESTING.md).

## Giao diện nhẹ và gọn

Bản beta.3 dùng xanh sage, trắng ấm, lavender và peach làm nền nhấn; chữ chính giữ sắc đậm để đọc rõ. Trang Hôm nay ưu tiên ghi nhận nhanh và lịch thuốc trước số liệu, thời tiết và hướng dẫn. Nút hỗ trợ nằm trên thanh đầu trang ở điện thoại để không che nội dung. Các nút thao tác chính cao ít nhất 44 px; cuộn trang tôn trọng cài đặt giảm chuyển động.

Đã tham khảo cách xem thông tin hằng ngày của [Apple Health](https://www.apple.com/health/), ghi nhận nhanh của [Bearable](https://bearable.app/) và luồng lịch thuốc của [Medisafe](https://medisafe.com/solutions/for-patients). Đây là lựa chọn thiết kế riêng của DailyHealth, dựa trên các trang giới thiệu chính thức; không sao chép hình ảnh hoặc bổ sung khả năng y khoa của các app đó.

[Ảnh điện thoại](./docs/screenshots/today-mobile.png) · [Ảnh máy tính với dữ liệu minh họa](./docs/screenshots/today-desktop.png). Đã rà soát 5 tab ở chiều rộng 320/360/390/768/1024/1440 px. Bộ tài nguyên ngoại tuyến giảm từ 32 xuống 20 tệp nhờ chỉ giữ WOFF2, vẫn đủ các bộ ký tự và độ đậm của phông tiếng Việt. Ảnh là hồ sơ trống hoặc dữ liệu minh họa, không chứa thông tin sức khỏe thật.

## Đi bộ với iPhone và Garmin Forerunner 55

**Cập nhật tự động:** trình duyệt không đọc được Apple Health, nên app dùng một Phím tắt trên iPhone. Đăng nhập, vào **Hôm nay → Cập nhật tự động → Tạo mã kết nối** rồi làm theo hướng dẫn một lần. Để lấy cả hai nguồn, nhân bản Phím tắt cho iPhone và Garmin Connect, giữ cùng mã và đổi bộ lọc nguồn cùng trường `p_source`. Trong **Phím tắt → Tự động hóa → Thời gian trong ngày**, chọn **Hằng ngày → Chạy ngay** và thêm tác vụ chạy từng Phím tắt. Chạy thử khi mở khóa để cấp quyền. Mỗi lần chạy gửi bước chân và quãng đường của 7 ngày gần nhất, kể cả khi DailyHealth đang đóng. Nếu iPhone khóa khi đến giờ, có thể thêm lịch chạy bù lúc đóng Garmin Connect. DailyHealth tự lấy số mới khi mở, khi quay lại, khi có mạng trở lại và mỗi 5 phút lúc đang xem. [Tự động hóa trên iPhone](https://support.apple.com/guide/shortcuts/add-automations-apdfbdbd7123/ios). Thời lượng buổi đi bộ vẫn cần nhập từ tệp theo các bước dưới đây.

1. Đồng bộ đồng hồ khi Garmin Connect đang mở. Trong Sức khỏe trên iPhone, mở ảnh hồ sơ → Ứng dụng và dịch vụ → Connect, cho phép ghi bước chân, quãng đường đi bộ + chạy và bài tập. [Hướng dẫn Garmin Connect](https://support.garmin.com/en-US/?faq=lK5FPB9iPF5PXFkIpFlFPA).
2. Trong Sức khỏe, mở ảnh hồ sơ → Xuất tất cả dữ liệu sức khỏe → Lưu vào Tệp. [Hướng dẫn xuất dữ liệu của Apple](https://support.apple.com/vi-vn/guide/iphone/iph5ede58c3d/ios).
3. Trong **Hôm nay → Nhập từ Apple Health**, chọn tệp ZIP hoặc XML, xem ngày và nguồn rồi lưu. Các ngày có trong tệp được cập nhật, những ngày khác giữ nguyên. App đọc tệp trên thiết bị và chỉ lưu tổng theo ngày vào hồ sơ. Bản sao JSON và đồng bộ hồ sơ đã bật sẽ bao gồm các tổng này.
4. Chọn ngày để xem bước, quãng đường đi bộ + chạy và thời lượng bài tập đi bộ. Mỗi chỉ số dùng Garmin nếu ngày đó có số liệu Garmin, sau đó mới đến iPhone. Quy tắc này có thể bỏ qua các bước chỉ mang điện thoại trong ngày có đeo đồng hồ. Báo cáo và CSV có số liệu theo kỳ đã chọn.
5. Trong **Hôm nay → Nhạc đi bộ**, chọn một trong chín bản hòa tấu riêng và chạm **Phát nhạc**. Nhạc phát lần lượt trong danh sách, tiếp tục khi chuyển tab trong app và có thể phát ngoại tuyến sau khi tài nguyên được lưu. Dùng thanh tua để chọn đoạn muốn nghe, dùng nút bài trước/kế tiếp hoặc bật **Lặp một bài**. App ghi nhớ chế độ lặp trên thiết bị. **Thêm nhạc từ máy** lưu tệp MP3/M4A của bạn trong trình duyệt này (không tải lên, không nằm trong bản sao JSON) và phát lần lượt. Nhạc Thư viện có nút điều khiển trên màn hình khóa; trình phát YouTube nhúng dừng khi khóa máy. Bật **Phát nhạc khi mở app** để ghi nhớ sở thích trên thiết bị. Safari có thể yêu cầu chạm phát ở phiên mới. [Chính sách phát âm thanh của WebKit](https://webkit.org/blog/6784/new-video-policies-for-ios/).

Mục **Nhạc trẻ · YouTube / Spotify** có sẵn danh sách Quang Vinh, nhạc trẻ 8x 9x và nhạc gần đây, phát từ kênh YouTube của nghệ sĩ hoặc hãng phát hành (sửa trong `src/lib/songs.ts`). Cũng có thể dán liên kết chia sẻ và chạm **Mở trình phát**. App ghi nhớ liên kết gần nhất trên thiết bị. Khi nội dung bị giới hạn trong trình nhúng, dùng nút mở trên nền tảng tương ứng. [Trình phát YouTube](https://developers.google.com/youtube/player_parameters) · [Trình phát Spotify](https://developer.spotify.com/documentation/embeds/tutorials/creating-an-embed).

Trong **Báo cáo → Tuần / Tháng**, mục đánh giá so sánh 7 hoặc 30 ngày trọn vẹn với kỳ liền trước, mặc định kết thúc hôm qua. Có thể đổi ngày để xem kỳ cũ. Mỗi chỉ số hiển thị số ngày có dữ liệu và mức thay đổi trung bình khi hai kỳ đều có số liệu cho ít nhất một nửa số ngày.

Vào **Hồ sơ → Giao diện** để chọn **Theo thiết bị**, **Sáng** hoặc **Tối**. Lựa chọn được lưu trên trình duyệt này.

## Chạy

Yêu cầu Node.js 22.12+ và npm. Thư mục chứa README này là gốc ứng dụng.

```bash
npm ci
npm run dev
```

`npm run build` tạo `dist/`, bao gồm manifest, icon và service worker được sinh từ toàn bộ tài nguyên đã build. `npm run preview` mở bản production cục bộ. Ngoại tuyến/service worker được kiểm tra trên bản production, không phải dev server.

## Chức năng đã triển khai

- Hồ sơ cá nhân, mục tiêu ngủ, lịch tái khám, liên hệ và kế hoạch xử trí do người dùng nhập.
- Tạo nhiều lịch thuốc, xác nhận đã uống/bỏ liều, sửa xác nhận, dừng lịch và giữ lịch sử. Không cho xác nhận liều chưa đến giờ. Báo cáo chỉ tính các liều đã đến giờ.
- Nhật ký theo ngày, giấc ngủ có trạng thái chưa rõ, tâm trạng, căng thẳng, vận động; ghi cơn/dấu hiệu kèm thời điểm, thời lượng và bối cảnh.
- Báo cáo 7/30/90/365 ngày, mức đầy đủ nhật ký, tỷ lệ liều đã xác nhận, CSV và in/lưu PDF qua trình duyệt. Cơn/dấu hiệu là số lần được nhập, không phải số cơn được thiết bị tự phát hiện.
- **Thời tiết nhắc bạn:** gợi ý giữ ấm, đeo khẩu trang, mang ô, chống nắng, uống nước, tránh dông, mặc nhiều lớp, trời nồm/khô/âm u; xem trước ngày mai và giờ dễ chịu để ra ngoài. Có thể nhận qua nhắc nền mỗi ngày.
- **Chuẩn bị & theo dõi:** đếm số thuốc còn lại và nhắc khi còn khoảng 7 ngày; nhắc tái khám trong 7 ngày tới; cả hai có thông báo nền khi đã bật; bấm giờ cơn với cảnh báo ở phút thứ 5; ghi bối cảnh cơn, khó chịu/tác dụng phụ và tổng hợp trong báo cáo, CSV. Chỉ đếm dữ liệu đã nhập, không suy ra nguyên nhân.
- Thời tiết thực từ Open-Meteo và US AQI từ CAMS qua Open-Meteo theo thành phố hoặc tọa độ làm tròn, hiển thị nguồn và thời điểm tải. Lỗi thời tiết không trở thành số 0 hay thông tin an toàn giả.
- Kế hoạch hôm nay từ mục tiêu ngủ và lịch thuốc; thư viện hướng dẫn có nguồn. Không dự đoán cơn, chẩn đoán hoặc đổi liều.
- Dữ liệu mẫu tách khỏi hồ sơ thật, JSON sao lưu/khôi phục có kiểm tra cấu trúc, xóa cục bộ có xác nhận.
- Offline app shell, icon, phông tiếng Việt tự lưu trữ, hướng dẫn sơ cứu và nhật ký. Không cache API, hồ sơ đám mây, token hay thời tiết qua service worker.
- Nhắc trong phiên đang mở nếu được cấp quyền; tài khoản, đồng bộ có kiểm tra phiên bản và đăng ký Web Push chỉ xuất hiện khi được cấu hình.

Không có cấu hình Supabase, app hoạt động cục bộ, không có đăng nhập hoặc gửi nhắc nền. Dữ liệu trong localStorage không được mã hóa bằng mật khẩu; mất dữ liệu trình duyệt có thể làm mất hồ sơ. Không dùng app như thiết bị theo dõi hay hệ thống cấp cứu.

## Kiểm tra

```bash
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

Kiểm thử logic: kỳ báo cáo, dữ liệu thiếu, thuốc tương lai/đã bỏ/chưa xác nhận, lịch sử khi dừng lịch, khung giờ nhắc theo múi giờ, và chặn endpoint Web Push tùy ý. Kiểm thử trình duyệt: lưu/đọc lại hồ sơ, thuốc, nhật ký, xuất dữ liệu, thời tiết thành công/lỗi và tải lại ngoại tuyến trên hai kích thước màn hình.

Để dùng Chromium có sẵn đặt `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/absolute/path/to/chrome`. Cấu hình điện thoại mô phỏng bằng Chromium, chưa thay thế kiểm tra Safari/iPhone và máy Android thật.

## Triển khai GitHub Pages

Repository: [`lacayroi/DailyHealth`](https://github.com/lacayroi/DailyHealth). Nội dung của thư mục ứng dụng này nằm ở gốc repository, nhánh `main`. Workflow nằm ở `.github/workflows/pages.yml` và kiểm thử cả trình duyệt trước khi triển khai. Nếu sử dụng một repo ở thư mục cha, chuyển workflow lên gốc repo và sửa working-directory/cache/artifact thành `app/` tương ứng.

1. Vào Settings → Pages → Source: GitHub Actions.
2. Workflow build/test và triển khai tự động. Đường dẫn mặc định là `/<tên-repo>/`.
3. Nếu dùng tên miền riêng hoặc repo `<owner>.github.io`, đặt repository variable `VITE_BASE_PATH=/`.
4. Các biến Supabase/VAPID công khai tùy chọn đặt trong Actions variables, không đưa khóa bí mật vào các biến `VITE_*`.

Lưu ý GitHub Pages có thể công khai giao diện dù repository riêng tư tùy gói/cấu hình. Dữ liệu sức khỏe không được commit. Chỉ source code và cấu hình không bí mật nằm trong Git.

## Supabase và thông báo nền (tùy chọn)

Xem [`supabase/README.md`](./supabase/README.md). Đã cấu hình project DailyHealth tại Singapore, schema có RLS, Auth PKCE, Edge Functions `daily-digest` / `push-test`, VAPID và Cron hằng phút dùng Vault. GitHub Actions có các biến công khai để build bản thật. Khóa bí mật được giữ ngoài Git. Có nút **Gửi thông báo thử** sau khi đăng ký thiết bị. Đã bật Gmail SMTP và hai mẫu email chứa mã OTP 8 chữ số để đăng nhập ngay trong app đã cài.

Gmail SMTP đã cấu hình ngày 15/12/2026, tên gửi DailyHealth, giới hạn Auth 30 email/giờ; mã OTP có hiệu lực 30 phút. Đã xác thực SMTP qua STARTTLS và kiểm tra Auth/OTP trên dịch vụ thật bằng tài khoản tạm, không gửi email. Kiểm tra nhận email bằng nút **Gửi email đăng nhập** trong app. Xem [tài liệu SMTP chính thức](https://supabase.com/docs/guides/auth/auth-smtp).

Giao diện nhắc nền không được quảng cáo là đã hoạt động khi thiếu cấu hình. Đăng ký với trình duyệt chỉ xác nhận subscription được lưu; để nhận được nhắc nền cần triển khai Edge Function và Cron thành công. Không đảm bảo giờ phát trên máy chính xác tuyệt đối; luôn có báo thức dự phòng cho thuốc quan trọng.

## Giới hạn cần giải quyết trước khi dùng rộng rãi

- Nội dung chuyên môn cần bác sĩ rà soát cho nhóm người dùng cụ thể; hiện chỉ dựa trên nguồn y tế được liên kết trong app. Không cá nhân hóa điều trị.
- Bản tin hiện dùng quy tắc đơn giản, không dùng mô hình dự báo hay LLM.
- Đã kiểm tra phân quyền trên Supabase thật bằng hai tài khoản tạm. Trước phát hành rộng cần hoàn thiện quy trình quyền truy cập, khôi phục, lưu giữ/xóa và sao lưu máy chủ cho dữ liệu sức khỏe thật.
- Đồng bộ khi app đang mở; thiết bị nhớ lựa chọn cho các lần mở sau và tạm dừng nếu tài khoản có thay đổi từ thiết bị khác. Tắt đồng bộ, đăng xuất hoặc xóa hồ sơ trên thiết bị sẽ bỏ lựa chọn này; nhắc nền dựa trên hồ sơ đã đồng bộ gần nhất. Thay đổi ở thiết bị chưa đồng bộ không được máy chủ biết.
- Khi đổi múi giờ điện thoại, rà soát giờ thuốc với đội ngũ điều trị và lưu lại hồ sơ trước khi bật lại nhắc nền. Không tự chuyển đổi phác đồ khi đi xa.
- Dữ liệu đồng hồ đến từ Phím tắt iPhone hoặc bản xuất Apple Health, không kết nối thẳng với Garmin. App không phát hiện cơn/té ngã tự động, không tự gọi cấp cứu hoặc nhắn người thân.
- Worker nhắc nền hiện giới hạn 1.000 tài khoản bật nhắc mỗi lần chạy. Cần hàng đợi, chia tải và giám sát trước mở rộng.
- Bản chạy thử Sites chỉ dành cho chủ sở hữu. Việc cài PWA/ngoại tuyến trên URL có lớp đăng nhập phụ thuộc phiên xác thực; kiểm thử phát hành trên tên miền dự định sử dụng.

## Nguồn

- [Epilepsy Foundation: Managing Triggers](https://www.epilepsy.com/manage/managing-triggers)
- [Epilepsy Foundation: Fitness and Exercise](https://www.epilepsy.com/lifestyle/diet-exercise/fitness)
- [Epilepsy Foundation: Seizure Diaries](https://www.epilepsy.com/manage/tracking/seizure-diaries)
- [Epilepsy Action: Seizure triggers](https://www.epilepsy.org.uk/info/seizure-triggers)
- [CDC: Seizure First Aid](https://www.cdc.gov/epilepsy/first-aid-for-seizures/)
- [Open-Meteo](https://open-meteo.com/) / CAMS, theo CC BY 4.0. Free API dành cho thử nghiệm/phi thương mại theo điều kiện nhà cung cấp; chọn gói thương mại trước kinh doanh. Chỉ số không khí là dữ liệu mô hình theo khu vực, không phải đo tại vị trí người dùng.
- Be Vietnam Pro từ Fontsource, SIL Open Font License, bản giấy phép trong `public/fonts/OFL.txt`.
