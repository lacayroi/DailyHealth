# Thử chức năng v0.1.0-beta.1

Mở [DailyHealth](https://lacayroi.github.io/DailyHealth/) bằng Chrome trên Android hoặc Safari trên iPhone. Giao diện được công khai; hồ sơ trong bản beta lưu trên trình duyệt của từng người, không lưu vào repository. Bắt đầu với dữ liệu giả để thử; có thể chọn **Xem bản minh họa** ở cuối trang.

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

## Phần chưa bật trong bản beta mặc định

- Đăng nhập, đồng bộ nhiều thiết bị và gửi thông báo khi đóng app cần cấu hình Supabase, VAPID và Cron theo [`supabase/README.md`](./supabase/README.md).
- Chưa tích hợp thiết bị đeo, phát hiện cơn, dự báo cơn, tự gọi cấp cứu hoặc tự nhắn người thân.
- Kiểm thử tự động mô phỏng màn hình điện thoại bằng Chromium; cần hoàn thành bảng trên trên Safari/iPhone và Android thật trước khi dùng rộng rãi.

## Kiểm thử tự động

```bash
npm ci
npm test
VITE_BASE_PATH=/DailyHealth/ npm run build
npx playwright install chromium
VITE_BASE_PATH=/DailyHealth/ npm run test:e2e
```

CI chạy 18 kiểm thử logic/PostgreSQL cục bộ và 8 kiểm thử trình duyệt. Dữ liệu thời tiết trong kiểm thử được mô phỏng để có thể kiểm tra cả thành công và lỗi; hãy kiểm tra kết nối thật bằng mục Thời tiết ở trên.

Nếu gặp lỗi, tạo [issue](https://github.com/lacayroi/DailyHealth/issues/new) kèm dòng máy, phiên bản hệ điều hành/trình duyệt, bước tái hiện và kết quả mong đợi. Che tên thuốc, thông tin cá nhân và nhật ký sức khỏe trước khi đính kèm ảnh hoặc tệp.
