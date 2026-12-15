# Thử chức năng v0.1.0-beta.2

Mở [DailyHealth](https://lacayroi.github.io/DailyHealth/) bằng Chrome trên Android hoặc Safari trên iPhone. Giao diện được công khai; hồ sơ mặc định lưu trên trình duyệt; chỉ đưa lên Supabase khi bạn đăng nhập và bật đồng bộ. Không lưu hồ sơ vào repository. Bắt đầu với dữ liệu giả để thử; có thể chọn **Xem bản minh họa** ở cuối trang.

## Danh sách kiểm tra trên điện thoại thật

| Chức năng | Cách thử | Kết quả mong đợi |
| --- | --- | --- |
| Cài PWA | Menu Chrome → Cài ứng dụng; Safari → Chia sẻ → Thêm vào Màn hình chính | Có icon, mở app ở chế độ riêng |
| Hồ sơ | Nhập tên, mục tiêu ngủ, liên hệ; Lưu hồ sơ rồi đóng/mở app | Giữ đúng thông tin trên cùng trình duyệt |
| Nhật ký ngày | Ghi giờ ngủ, tâm trạng và ghi chú; mở lại ngày đó để sửa | Trang Hôm nay, nhật ký và báo cáo cập nhật |
| Nhật ký cơn/dấu hiệu | Nhập một ghi nhận giả với thời điểm đã qua | Hiện trong Nhật ký, tính vào số lần đã ghi |
| Lịch thuốc | Tạo lịch giả theo giờ đã qua, xác nhận Đã uống; thử Sửa và Bỏ liều | Báo cáo tách đã uống, đã bỏ và chưa xác nhận; không xác nhận được giờ tương lai |
| Thời tiết | Chọn thành phố hoặc cấp quyền vị trí; thử từ chối quyền | Có dữ liệu/nguồn/thời điểm hoặc báo lỗi và cho chọn thành phố |
| Báo cáo | Đổi Tuần/Tháng/Quý/Năm, Xuất CSV và In/lưu PDF | Số liệu thay đổi đúng khoảng; tải được báo cáo |
| Sao lưu | Tải JSON, sửa hồ sơ, khôi phục JSON đã tải | Sau xác nhận, dữ liệu trở lại bản sao; tệp không hợp lệ bị từ chối |
| Ngoại tuyến | Tải app xong, tắt mạng, đóng/mở lại, ghi nhật ký | Mở và ghi được; thời tiết cần mạng |
| Dữ liệu mẫu | Vào chế độ minh họa, sửa dữ liệu mẫu rồi Về hồ sơ thật | Hồ sơ thật giữ nguyên |
| Hỗ trợ | Mở nút Hỗ trợ, xem liên hệ đã cấu hình | Hiện hướng dẫn; không tự gọi hay nhắn tin |
| Nhắc trong phiên mở | Cho phép thông báo, đặt một giờ thuốc giả sắp tới, giữ app mở | Có lời nhắc nếu trình duyệt và thiết bị cho phép |

Không dùng lịch giả để quyết định uống thuốc thật. Xóa dữ liệu thử sau khi kiểm tra. Khi thử ngoại tuyến, chờ trang tải hoàn tất lần đầu để service worker lưu tài nguyên.

## Tài khoản và nhắc nền đã cấu hình

1. Vào **Hồ sơ → Tài khoản & sao lưu**, nhập email quản trị Supabase, mở liên kết trên cùng trình duyệt đã yêu cầu. Khi Gmail SMTP và mẫu email riêng đã được áp dụng, có thể chọn **Đăng nhập bằng mã trong email** và nhập mã 8 chữ số ngay trong app đã cài. Máy chủ email mặc định giới hạn 2 email/giờ và chỉ gửi cho nhóm quản trị; cần custom SMTP để thử với email khác.
2. Bật **Đồng bộ khi app đang mở**, chờ “Đã đồng bộ với tài khoản”. Chuyển sang Lịch thuốc, sửa lịch thử rồi về Hồ sơ: đồng bộ vẫn hoạt động.
3. Chọn loại nhắc và giờ bản tin, bấm **Bật nhắc nền**, cấp quyền thông báo. iPhone cần cài lên Home Screen và mở app đã cài để thao tác.
4. Bấm **Gửi thông báo thử**. Dịch vụ nhận yêu cầu chưa đồng nghĩa máy đã hiển thị; kiểm tra vùng thông báo của điện thoại. Giới hạn một lần được chấp nhận mỗi phút trên mỗi thiết bị.
5. Đặt lịch thuốc giả sắp tới, chờ đồng bộ, đóng app rồi chờ thông báo. Kiểm tra thêm khi màn hình khóa, chế độ tập trung, mất mạng và khi tắt nhắc.
6. Tổng kết tuần/tháng/năm gửi vào thứ Hai/ngày 1/01-01, theo múi giờ và giờ bản tin đã chọn. Xem chi tiết cấu hình ở [`supabase/README.md`](./supabase/README.md).

## Giới hạn kiểm thử
- Chưa tích hợp thiết bị đeo, phát hiện cơn, dự báo cơn, tự gọi cấp cứu hoặc tự nhắn người thân.
- Kiểm thử tự động mô phỏng màn hình điện thoại bằng Chromium; cần hoàn thành bảng trên trên Safari/iPhone và Android thật trước khi dùng rộng rãi.

## Kiểm thử tự động

```bash
npm ci
npm test
VITE_BASE_PATH=/DailyHealth/ npm run build
npx playwright install chromium
VITE_BASE_PATH=/DailyHealth/ E2E_CLOUD=1 npm run test:e2e
```

CI chạy 24 kiểm thử logic/PostgreSQL cục bộ và 12 kiểm thử trình duyệt khi bật cấu hình cloud. Test cloud dùng phiên và API giả trong trình duyệt, không tạo tài khoản thật. `npm run check:supabase` kiểm tra dịch vụ thật bằng hai tài khoản tạm, không gửi email/push và xóa tài khoản sau kiểm tra. Dữ liệu thời tiết trong kiểm thử được mô phỏng để có thể kiểm tra cả thành công và lỗi; hãy kiểm tra kết nối thật bằng mục Thời tiết ở trên.

Nếu gặp lỗi, tạo [issue](https://github.com/lacayroi/DailyHealth/issues/new) kèm dòng máy, phiên bản hệ điều hành/trình duyệt, bước tái hiện và kết quả mong đợi. Che tên thuốc, thông tin cá nhân và nhật ký sức khỏe trước khi đính kèm ảnh hoặc tệp.
