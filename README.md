# Gót Mộc

Website tĩnh trong `dist/`. Trang quản trị ở `dist/quantrivien/index.html`, báo cáo ở `dist/quantrivien/baocao.html`. Backend Apps Script nằm ngoài thư mục website.

Xem [nội dung thương hiệu và website Gót Mộc](data/website/noi-dung-website.md) để tra cứu nội dung thương hiệu, sản phẩm và các mục dự kiến trên website. [Tư liệu gốc](data/README.md) nằm trong `data/`. Website dùng ảnh WebP trong `dist/assets/`.

Thanh điều hướng nhanh dùng React, Framer Motion và Lucide. Dải lụa ở Hero dùng WebGL, với nền kem tĩnh khi hiệu ứng tắt. Khi sửa `src/dock.tsx` hoặc các thành phần trong `src/components/`, chạy `npm ci` rồi `npm run build:dock` trong thư mục `got-moc/`. Kết quả nằm ở `dist/dock.js` để máy chủ tiếp tục phục vụ trực tiếp thư mục `dist/`.

## Showcase 3D trang chủ

Showcase dựng năm bệ đá và bóng đổ bằng WebGL trên nền `dist/assets/showcase/limestone-studio.webp`. Vị trí và màu bệ nằm trong `PLINTHS`, tên mẫu nằm trong `CLOG_MODELS` của `src/components/ClogStage3D.tsx`. Xuất mẫu guốc riêng, bỏ phông studio, đèn và camera, kèm texture trong GLB.

Các GLB guốc trên web dùng texture bake từ file Blender gốc. Từ thư mục `got-moc/`, ví dụ xuất lại Re:Play bằng Blender 5.3:

```sh
blender -b data/model3D/re-play.blend -t 6 --python-exit-code 1 \
  -P scripts/bake-showcase.py -- /tmp/re-play.glb
```

Script giữ riêng UV nguồn và UV bake, rồi nhúng Base Color, normal tangent-space và roughness/metallic theo từng vật liệu. Xuất ra thư mục tạm, kiểm tra mẫu trong trình duyệt trước khi thay GLB ở `dist/assets/showcase/`. Có thể nén texture bằng WebP và hình học bằng Meshopt như các bản đang phục vụ. Khi nén các map normal và roughness/metallic, dùng chế độ lossless.

Chạy `npm run check:showcase` và `npm run build:showcase` sau khi sửa mã hoặc thay GLB hay HDR. Bundle `dist/vong-xoay.js` được tải khi người dùng cuộn đến gần showcase. Khi mở bằng `file://`, trang đọc các mô hình và ánh sáng từ `dist/assets/showcase/du-lieu-cuc-bo.js`. Môi trường ánh sáng dùng bản đóng gói cục bộ của [studio_small_03](https://polyhaven.com/a/studio_small_03).

## Xưởng Thử Đồ 360°

Xưởng dùng phần đế từ năm GLB của showcase. Quai được dựng theo mép đế và dùng texture Canvas để mô phỏng tám lựa chọn chất liệu. Khi sửa `src/atelier.js`, chạy `npm run build:atelier` để cập nhật `dist/atelier.js`.

## Kết nối bảng tính và quản trị

1. Tạo **một Google Sheet riêng cho Gót Mộc**. Đặt múi giờ của bảng tính và dự án Apps Script là Việt Nam (`Asia/Ho_Chi_Minh`).
2. Trong Sheet chọn **Tiện ích mở rộng → Apps Script**. Dán nội dung `apps-script/Code.gs` vào một tệp mã, lưu rồi chạy **`khoiTaoGotMoc`** và cấp quyền. Hàm này ghim ID bảng tính, tạo các tab và làm mới báo cáo. Có thể chạy lại để cập nhật bố cục.
3. Tải lại Sheet. Trong menu **Gót Mộc**, dùng **Đặt tài khoản quản trị** để tạo admin chính. Chọn **Bật gửi email nền** nếu muốn xử lý hàng chờ email xác nhận. **Gửi email thử cho tôi** gửi thử đến chính tài khoản thực hiện.
4. Trong Apps Script chọn **Triển khai → Lượt triển khai mới → Ứng dụng web**. Chọn thực thi với tư cách chủ triển khai và cấp quyền truy cập công khai nếu muốn khách gửi form mà không cần tài khoản Google. Sao chép URL kết thúc bằng `/exec` vào `endpoint` trong `dist/cau-hinh.js`. URL phải trả JSON có `"app":"got-moc"`.
5. Phát hành thư mục `dist/` trên hosting của Gót Mộc. Mở `/quantrivien/` để đăng nhập. Admin chính tạo tài khoản phụ, phân quyền và xem nhật ký ngay trong trang này. Khi sửa Apps Script sau đó, cập nhật phiên bản triển khai đang dùng để giữ URL.

Mở trực tiếp `dist/index.html` trong trình duyệt để xem website và showcase 3D. Giữ các tệp đi kèm trong thư mục `dist/`. Luồng đặt hàng minh họa dùng giá tham khảo, tạo mã xác nhận trong trình duyệt và chỉ lưu giỏ hàng. Form liên hệ xác nhận khi nhận mã từ backend.

Thông tin khách lưu trong Sheet riêng. Quyền chia sẻ trực tiếp Google Sheet do chủ bảng tính quản lý. Tài khoản phụ chỉ cần quyền phù hợp trên trang quản trị.

## Dữ liệu và báo cáo

- **Website**. Có ba lookbook, Xưởng Thử Đồ 360°, cẩm nang phối đồ và đặt hàng minh họa cho nhiều mẫu/size. Các đường dẫn tư vấn 1:1, quà tặng, quai rời, Trạm trải nghiệm & Workshop DIY và tra cứu chọn đúng loại yêu cầu trong form liên hệ. Yêu cầu từ trang trải nghiệm dùng loại `Workshop DIY` trong Apps Script. Để nhận các loại liên hệ mới, triển khai Apps Script từ phiên bản `1.1.0`. Mã liên hệ trả về dạng `LH-0001`.
- **Tạp chí**. Bài nháp chỉ có trong quản trị. Bài xuất bản hoặc hẹn giờ xuất hiện ở `#/tap-chi` theo thời gian đặt.
- **Bộ đếm**. Có thể bật `trackVisits` trong cấu hình website. Website chỉ ghi lượt xem cho người đã đồng ý ở trang Chính sách dữ liệu. Lượt quản trị đã đăng nhập được bỏ qua trên cùng trình duyệt. Nếu hosting trên Vercel và có bật Web Analytics, điền đường dẫn script được Vercel cấp vào `vercelAnalyticsScript`; script cũng chỉ tải cho người đã đồng ý.
- **Mạng xã hội và quảng cáo**. Điền số liệu vào các tab Facebook, Instagram, TikTok và Quảng cáo đã tạo sẵn. Kết nối tự động qua menu tương ứng trong Sheet khi nhóm có tài khoản tích hợp. Vercel cần tên dự án và token riêng. Meta cần quyền với Fanpage Gót Mộc và tài khoản Instagram đã liên kết. TikTok cần Client Key/Secret và Redirect URI đúng URL trang quản trị đã đăng ký với TikTok. Các khóa tích hợp lưu trong Script Properties.
- **Báo cáo cuối kỳ**. Trang báo cáo mở được ở chế độ Khung báo cáo trước khi cài đặt backend. Tài khoản có quyền Lượt truy cập có thể chọn ngày để xem số trực tiếp hoặc mở bản đã chốt. Admin chính có thể lưu bản chốt. Dùng nút **Trình chiếu** hoặc **In PDF** để trình bày hay xuất bộ slide. Biểu đồ theo ngày hiện tối đa 60 ngày gần nhất của khoảng đã chọn. Nếu có ngày bắt đầu chiến dịch chính thức, có thể đặt `campaignStart` trong cấu hình website.

Tài liệu chính thức: [Triển khai ứng dụng web Apps Script](https://developers.google.com/apps-script/guides/web).
